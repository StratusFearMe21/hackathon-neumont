import { auth } from "@/lib/auth/server";
import { pollAssignmentCall, startAssignmentCall } from "@/lib/assignment-call-store";
import { getGuestCallKey, hashGuestCallSecret, magicLinkRequiresAccount, setGuestCallCookie } from "@/lib/assignment-guest";
import { isRoomUuid } from "@/lib/calls";
import { isMagicLinkId, readGuestName } from "@/lib/magic-links";

async function getSignedInCaller() {
  const { data: session, error } = await auth.getSession();
  if (error) return Response.json({ error: "Could not verify your session." }, { status: 503 });
  if (!session?.user) return Response.json({ error: "Sign in to call a coach." }, { status: 401 });
  return { userId: session.user.id };
}

export async function POST(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    return Response.json({ error: "Expected JSON." }, { status: 415 });
  }
  const body = await request.json().catch(() => null);
  const action = body?.action;
  if (action !== "start" && action !== "poll" && action !== "cancel") {
    return Response.json({ error: "Invalid call request." }, { status: 400 });
  }

  try {
    if (action === "start") {
      const { linkId, attemptId } = body;
      if (typeof linkId !== "string" || !isMagicLinkId(linkId) || typeof attemptId !== "string" ||
        !isRoomUuid(attemptId)) {
        return Response.json({ error: "Invalid assignment call request." }, { status: 400 });
      }
      if (!process.env.LIVEKIT_URL || !process.env.LIVEKIT_API_KEY || !process.env.LIVEKIT_API_SECRET) {
        return Response.json({ error: "Video calling is not configured." }, { status: 503 });
      }
      if (magicLinkRequiresAccount) {
        const caller = await getSignedInCaller();
        if (caller instanceof Response) return caller;
        return Response.json({ call: await startAssignmentCall({ ...caller, attemptId }, linkId) });
      }

      const name = readGuestName(body.name);
      if (!name) return Response.json({ error: "Enter your name to call a coach." }, { status: 400 });

      // The guest's random attempt ID authorizes a retry if the initial response was lost.
      // It differs from the public room ID and is stored only as a hash in the database.
      const guestKey = hashGuestCallSecret(attemptId);
      const call = await startAssignmentCall({ guestKey, name }, linkId);
      if (call) await setGuestCallCookie(call.id, attemptId);
      return Response.json({ call });
    }

    const { id } = body;
    if (typeof id !== "string" || !isRoomUuid(id)) {
      return Response.json({ error: "Invalid call request." }, { status: 400 });
    }
    const guestKey = await getGuestCallKey(id);
    const caller = guestKey ? { guestKey } : await getSignedInCaller();
    if (caller instanceof Response) return caller;
    const call = await pollAssignmentCall(caller, id, action === "cancel");
    if (!call) return Response.json({ error: "Could not find your call request." }, { status: 404 });
    return Response.json({ call });
  } catch (error) {
    console.error("Assignment call request failed", error);
    return Response.json({ error: "Could not reach the call service. Try again." }, { status: 503 });
  }
}
