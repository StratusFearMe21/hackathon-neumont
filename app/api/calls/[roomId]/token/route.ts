import { AccessToken, TrackSource } from "livekit-server-sdk";
import { getCallParticipant } from "@/lib/call-participant";
import { isCallId } from "@/lib/calls";

export async function POST(
  _request: Request,
  { params }: RouteContext<"/api/calls/[roomId]/token">,
) {
  const { roomId } = await params;
  if (!isCallId(roomId)) {
    return Response.json({ error: "Invalid call link." }, { status: 400 });
  }

  const access = await getCallParticipant(roomId, true);
  if (access.status === "signed-out") {
    return Response.json({ error: "Sign in to join the call." }, { status: 401 });
  }
  if (access.status === "forbidden") {
    return Response.json({ error: "This call is only available to the caller and the coach who accepted it." }, { status: 403 });
  }
  if (access.status !== "allowed") {
    return Response.json({ error: "Could not verify access to the call." }, { status: 503 });
  }

  const { LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET } = process.env;
  if (!LIVEKIT_URL || !LIVEKIT_API_KEY || !LIVEKIT_API_SECRET) {
    return Response.json({ error: "Video calling is not configured." }, { status: 503 });
  }

  const token = new AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET, {
    identity: access.participant.id,
    name: access.participant.name,
    ttl: "5m",
  });
  token.addGrant({
    room: `call-${roomId}`,
    roomJoin: true,
    canPublish: true,
    canPublishSources: [TrackSource.CAMERA, TrackSource.MICROPHONE],
    canSubscribe: true,
    canPublishData: true,
  });

  return Response.json(
    { serverUrl: LIVEKIT_URL, token: await token.toJwt() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
