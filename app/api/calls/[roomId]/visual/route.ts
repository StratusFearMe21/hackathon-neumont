import { ParticipantInfo_State, RoomServiceClient, ServerError } from "livekit-server-sdk";
import { generateDiagramData } from "visuals";
import { auth } from "@/lib/auth/server";
import {
  MAX_VISUAL_KEYPHRASES,
  MAX_VISUAL_KEYPHRASE_LENGTH,
  VISUAL_GENERATION_DEADLINE,
} from "@/lib/call-visuals";
import { isCallId } from "@/lib/calls";

const GENERATION_TIMEOUT_MS = 60_000;
export const maxDuration = 90;

export async function POST(request: Request, { params }: RouteContext<"/api/calls/[roomId]/visual">) {
  const { roomId } = await params;
  if (!isCallId(roomId)) {
    return Response.json({ error: "Invalid call link." }, { status: 400 });
  }

  const { data: session, error } = await auth.getSession({
    query: { disableCookieCache: "true" },
  });
  if (error) {
    return Response.json({ error: "Could not verify your session." }, { status: 503 });
  }
  if (!session?.user) {
    return Response.json({ error: "Sign in to create a visual." }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const keywords: unknown = body?.keywords;
  if (!Array.isArray(keywords) || !keywords.length || keywords.length > MAX_VISUAL_KEYPHRASES ||
    keywords.some((phrase) => typeof phrase !== "string" ||
      !phrase.trim() || phrase.length > MAX_VISUAL_KEYPHRASE_LENGTH)) {
    return Response.json({ error: `Choose between 1 and ${MAX_VISUAL_KEYPHRASES} keyphrases.` }, { status: 400 });
  }

  const { LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET, CEREBRAS_API_KEY } = process.env;
  if (!LIVEKIT_URL || !LIVEKIT_API_KEY || !LIVEKIT_API_SECRET || !CEREBRAS_API_KEY) {
    return Response.json({ error: "Visual generation is not configured." }, { status: 503 });
  }

  const rooms = new RoomServiceClient(LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET);
  const room = `call-${roomId}`;
  const identity = session.user.id;
  let deadline: string | undefined;
  let participantSid: string | undefined;
  try {
    const participant = await rooms.getParticipant(room, identity);
    if (participant.state !== ParticipantInfo_State.ACTIVE) {
      return Response.json({ error: "Join the call to create a visual." }, { status: 403 });
    }
    if (Number(participant.attributes[VISUAL_GENERATION_DEADLINE]) > Date.now()) {
      return Response.json({ error: "You already have a visual in progress." }, { status: 409 });
    }

    participantSid = participant.sid;
    deadline = String(Date.now() + GENERATION_TIMEOUT_MS + 15_000);
    await rooms.updateParticipant(room, identity, {
      attributes: { [VISUAL_GENERATION_DEADLINE]: deadline },
    });

    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(GENERATION_TIMEOUT_MS)]);
    const visual = await generateDiagramData(keywords, { signal });
    signal.throwIfAborted();
    const current = await rooms.getParticipant(room, identity);
    if (current.sid !== participantSid || current.attributes[VISUAL_GENERATION_DEADLINE] !== deadline) {
      return Response.json({ error: "The call connection changed. Try again." }, { status: 409 });
    }
    await rooms.updateRoomMetadata(room, JSON.stringify({ visual }));
    return new Response(null, { status: 204 });
  } catch (error) {
    if (error instanceof ServerError && error.status === 404) {
      return Response.json({ error: "Join the call to create a visual." }, { status: 403 });
    }
    console.error("Could not create the call visual.", error);
    return Response.json({ error: "Could not create the visual. Try again." }, { status: 502 });
  } finally {
    if (deadline) {
      try {
        const current = await rooms.getParticipant(room, identity);
        if (current.sid === participantSid && current.attributes[VISUAL_GENERATION_DEADLINE] === deadline) {
          await rooms.updateParticipant(room, identity, {
            attributes: { [VISUAL_GENERATION_DEADLINE]: "" },
          });
        }
      } catch (error) {
        if (!(error instanceof ServerError && error.status === 404)) {
          console.warn("Could not clear call visual progress.", error);
        }
      }
    }
  }
}
