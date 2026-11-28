import { ParticipantInfo_State, RoomServiceClient, ServerError } from "livekit-server-sdk";
import { generateDiagramData } from "visuals";
import { getCallParticipant } from "@/lib/call-participant";
import {
  MAX_VISUAL_KEYPHRASES,
  MAX_VISUAL_KEYPHRASE_LENGTH,
  VISUAL_GENERATION_DEADLINE,
  type CallVisualOption,
} from "@/lib/call-visuals";
import { isCallId } from "@/lib/calls";

const GENERATION_TIMEOUT_MS = 60_000;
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

  const access = await getCallParticipant(roomId, true);
  if (access.status === "signed-out") {
    return Response.json({ error: "Sign in to use call visuals." }, { status: 401 });
  }
  if (access.status === "forbidden") return joinCallResponse();
  if (access.status !== "allowed") {
    return Response.json({ error: "Could not verify access to the call." }, { status: 503 });
  }

  const { LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET } = process.env;
  if (!LIVEKIT_URL || !LIVEKIT_API_KEY || !LIVEKIT_API_SECRET) {
    return Response.json({ error: "Call visuals are not configured." }, { status: 503 });
  }

  return {
    rooms: new RoomServiceClient(LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET),
    room: `call-${roomId}`,
    identity: access.participant.id,
  };
}

function isMissingParticipant(error: unknown) {
  return error instanceof ServerError && error.status === 404;
}

function joinCallResponse() {
  return Response.json({ error: "Join the call to use visuals." }, { status: 403 });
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
    const options: CallVisualOption[] = graphs.map((graph, index) => ({
      label: formats[index].label,
      graph,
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
