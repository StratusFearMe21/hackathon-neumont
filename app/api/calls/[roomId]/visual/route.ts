import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { ParticipantInfo_State, RoomServiceClient, ServerError } from "livekit-server-sdk";
import { generateDiagramData } from "visuals";
import { auth } from "@/lib/auth/server";
import {
  MAX_VISUAL_KEYPHRASES,
  MAX_VISUAL_KEYPHRASE_LENGTH,
  VISUAL_GENERATION_DEADLINE,
  type CallVisualOption,
} from "@/lib/call-visuals";
import { isCallId } from "@/lib/calls";

const GENERATION_TIMEOUT_MS = 60_000;
const SELECTION_LIFETIME_MS = 60 * 60_000;
const formats = [
  { format: "concept_map", label: "Concept map" },
  { format: "illustration", label: "Illustration" },
  { format: "worked_example", label: "Worked example" },
] as const;
export const maxDuration = 90;

async function getCallContext(roomId: string) {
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
    return Response.json({ error: "Sign in to use call visuals." }, { status: 401 });
  }

  const { LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET } = process.env;
  if (!LIVEKIT_URL || !LIVEKIT_API_KEY || !LIVEKIT_API_SECRET) {
    return Response.json({ error: "Call visuals are not configured." }, { status: 503 });
  }

  return {
    rooms: new RoomServiceClient(LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET),
    room: `call-${roomId}`,
    identity: session.user.id,
    signingKey: LIVEKIT_API_SECRET,
  };
}

type CallContext = Exclude<Awaited<ReturnType<typeof getCallContext>>, Response>;

function isMissingParticipant(error: unknown) {
  return error instanceof ServerError && error.status === 404;
}

function joinCallResponse() {
  return Response.json({ error: "Join the call to use visuals." }, { status: 403 });
}

function signSelection(context: CallContext, sid: string, expiresAt: number, graph: unknown) {
  return createHmac("sha256", context.signingKey)
    .update(JSON.stringify(["call-visual-selection", context.room, context.identity, sid, expiresAt, graph]))
    .digest();
}

export async function POST(request: Request, { params }: RouteContext<"/api/calls/[roomId]/visual">) {
  const context = await getCallContext((await params).roomId);
  if (context instanceof Response) return context;

  const body = await request.json().catch(() => null);
  const keywords: unknown = body?.keywords;
  if (!Array.isArray(keywords) || !keywords.length || keywords.length > MAX_VISUAL_KEYPHRASES ||
    keywords.some((phrase) => typeof phrase !== "string" ||
      !phrase.trim() || phrase.length > MAX_VISUAL_KEYPHRASE_LENGTH)) {
    return Response.json({ error: `Choose between 1 and ${MAX_VISUAL_KEYPHRASES} keyphrases.` }, { status: 400 });
  }

  if (!process.env.CEREBRAS_API_KEY) {
    return Response.json({ error: "Visual generation is not configured." }, { status: 503 });
  }

  const { rooms, room, identity } = context;
  const generation = new AbortController();
  let deadline: string | undefined;
  let participantSid: string | undefined;
  try {
    const participant = await rooms.getParticipant(room, identity);
    if (participant.state !== ParticipantInfo_State.ACTIVE) {
      return joinCallResponse();
    }
    if (Number(participant.attributes[VISUAL_GENERATION_DEADLINE]) > Date.now()) {
      return Response.json({ error: "You already have a visual in progress." }, { status: 409 });
    }

    participantSid = participant.sid;
    deadline = String(Date.now() + GENERATION_TIMEOUT_MS + 15_000);
    await rooms.updateParticipant(room, identity, {
      attributes: { [VISUAL_GENERATION_DEADLINE]: deadline },
    });

    const signal = AbortSignal.any([request.signal, generation.signal, AbortSignal.timeout(GENERATION_TIMEOUT_MS)]);
    const graphs = await Promise.all(formats.map(({ format }) => generateDiagramData(keywords, { format, signal })));
    signal.throwIfAborted();
    const current = await rooms.getParticipant(room, identity);
    if (current.sid !== participantSid || current.attributes[VISUAL_GENERATION_DEADLINE] !== deadline) {
      return Response.json({ error: "The call connection changed. Try again." }, { status: 409 });
    }
    const expiresAt = Date.now() + SELECTION_LIFETIME_MS;
    const options: CallVisualOption[] = graphs.map((graph, index) => ({
      label: formats[index].label,
      graph,
      selection: {
        expiresAt,
        signature: signSelection(context, current.sid, expiresAt, graph).toString("base64url"),
      },
    }));
    return Response.json({ options }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (isMissingParticipant(error)) return joinCallResponse();
    console.error("Could not create call visual options.", error);
    return Response.json({ error: "Could not create the visual options. Try again." }, { status: 502 });
  } finally {
    generation.abort();
    if (deadline) {
      try {
        const current = await rooms.getParticipant(room, identity);
        if (current.sid === participantSid && current.attributes[VISUAL_GENERATION_DEADLINE] === deadline) {
          await rooms.updateParticipant(room, identity, {
            attributes: { [VISUAL_GENERATION_DEADLINE]: "" },
          });
        }
      } catch (error) {
        if (!isMissingParticipant(error)) {
          console.warn("Could not clear call visual progress.", error);
        }
      }
    }
  }
}

export async function PUT(request: Request, { params }: RouteContext<"/api/calls/[roomId]/visual">) {
  const context = await getCallContext((await params).roomId);
  if (context instanceof Response) return context;

  const body = await request.json().catch(() => null);
  const graph: unknown = body?.graph;
  const { expiresAt, signature } = body?.selection ?? {};
  if (!graph || typeof graph !== "object" || !Number.isSafeInteger(expiresAt) ||
    typeof signature !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(signature)) {
    return Response.json({ error: "Choose one of the visual options." }, { status: 400 });
  }
  if (expiresAt <= Date.now()) {
    return Response.json({ error: "These previews expired. Go back and generate new options." }, { status: 410 });
  }

  const { rooms, room, identity } = context;
  try {
    const participant = await rooms.getParticipant(room, identity);
    if (participant.state !== ParticipantInfo_State.ACTIVE) return joinCallResponse();
    // Only share a diagram that was generated for this participant in this call.
    if (!timingSafeEqual(Buffer.from(signature, "base64url"), signSelection(context, participant.sid, expiresAt, graph))) {
      return Response.json({ error: "This visual option is unavailable. Go back and generate new options." }, { status: 403 });
    }

    await rooms.updateRoomMetadata(room, JSON.stringify({ visual: graph, visualId: randomUUID() }));
    return new Response(null, { status: 204 });
  } catch (error) {
    if (isMissingParticipant(error)) return joinCallResponse();
    console.error("Could not share the call visual.", error);
    return Response.json({ error: "Could not share the visual. Try again." }, { status: 502 });
  }
}
