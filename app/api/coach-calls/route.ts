import { setTimeout as delay } from "node:timers/promises";
import { auth } from "@/lib/auth/server";
import { acceptAssignmentCall, declineAssignmentCall, getCoachCallUpdate, setCoachCallStatus } from "@/lib/assignment-call-store";
import { isRoomUuid } from "@/lib/calls";
import { getUserRole } from "@/lib/dashboard/roles";

export const maxDuration = 35;

async function verifyCoach(expectedId: unknown, fresh: boolean) {
  const { data: session, error } = await auth.getSession(fresh
    ? { query: { disableCookieCache: "true" } }
    : undefined);
  if (error) return Response.json({ error: "Could not verify your session." }, { status: 503 });
  if (!session?.user) return Response.json({ error: "Sign in to receive calls." }, { status: 401 });
  const coachId = session.user.id;
  if (expectedId !== coachId || await getUserRole(coachId) !== "coach") {
    return Response.json({ error: "Only coaches can receive assignment calls." }, { status: 403 });
  }
  return coachId;
}

export async function GET(request: Request) {
  try {
    const coachId = await verifyCoach(new URL(request.url).searchParams.get("coachId"), false);
    if (coachId instanceof Response) return coachId;

    const lifetime = new AbortController();
    const signal = AbortSignal.any([request.signal, lifetime.signal, AbortSignal.timeout(25_000)]);
    const encoder = new TextEncoder();
    let sentUpdate = false;
    const stream = new ReadableStream<Uint8Array>({
      async pull(controller) {
        try {
          if (sentUpdate) await delay(2_000, undefined, { signal });
          signal.throwIfAborted();
          const update = await getCoachCallUpdate(coachId);
          signal.throwIfAborted();
          controller.enqueue(encoder.encode(`retry: 1000\ndata: ${JSON.stringify(update)}\n\n`));
          sentUpdate = true;
          if (update.status !== "live") controller.close();
        } catch (error) {
          if (!signal.aborted) console.error("Coach call stream failed", error);
          if (!lifetime.signal.aborted) controller.close();
        }
      },
      cancel() { lifetime.abort(); },
    });
    return new Response(stream, { headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    } });
  } catch (error) {
    console.error("Could not start the coach call stream", error);
    return Response.json({ error: "Could not reach the call service." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    return Response.json({ error: "Expected JSON." }, { status: 415 });
  }
  const body = await request.json().catch(() => null);
  const action = body?.action;

  try {
    const coachId = await verifyCoach(body?.coachId, true);
    if (coachId instanceof Response) return coachId;

    if (action === "status") {
      const { status } = body;
      if (status !== "live" && status !== "busy" && status !== "offline") {
        return Response.json({ error: "Invalid coach status." }, { status: 400 });
      }
      await setCoachCallStatus(coachId, status);
      return Response.json({ status });
    }

    const id = body?.id;
    if ((action !== "accept" && action !== "decline") || typeof id !== "string" ||
      !isRoomUuid(id)) {
      return Response.json({ error: "Invalid incoming call." }, { status: 400 });
    }

    if (action === "decline") {
      await declineAssignmentCall(coachId, id);
      return Response.json({});
    }

    if (!await acceptAssignmentCall(coachId, id)) {
      return Response.json({ error: "This call is no longer available." }, { status: 409 });
    }
    return Response.json({ id });
  } catch (error) {
    console.error("Coach call request failed", error);
    return Response.json({ error: "Could not reach the call service. Try again." }, { status: 503 });
  }
}
