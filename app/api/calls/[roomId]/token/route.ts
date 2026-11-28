import { AccessToken, TrackSource } from "livekit-server-sdk";
import { auth } from "@/lib/auth/server";
import { isCallId } from "@/lib/calls";

export async function POST(
  _request: Request,
  { params }: RouteContext<"/api/calls/[roomId]/token">,
) {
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
    return Response.json({ error: "Sign in to join the call." }, { status: 401 });
  }

  const { LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET } = process.env;
  if (!LIVEKIT_URL || !LIVEKIT_API_KEY || !LIVEKIT_API_SECRET) {
    return Response.json({ error: "Video calling is not configured." }, { status: 503 });
  }

  const token = new AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET, {
    identity: session.user.id,
    name: session.user.name,
    ttl: "5m",
  });
  token.addGrant({
    room: `call-${roomId}`,
    roomJoin: true,
    canPublish: true,
    canPublishSources: [TrackSource.CAMERA, TrackSource.MICROPHONE],
    canSubscribe: true,
    canPublishData: false,
  });

  return Response.json(
    { serverUrl: LIVEKIT_URL, token: await token.toJwt() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
