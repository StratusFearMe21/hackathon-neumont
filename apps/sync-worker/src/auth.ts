import { jwtVerify } from 'jose'

// Room tokens are HS256 JWTs signed by the Next.js app with ROOM_TOKEN_SECRET:
//   { sub: userId, room: roomId, readonly?: boolean, aud: 'tldraw-sync', exp }
// The app decides who may join which room and whether they can draw; this Worker only enforces it.
export const ROOM_TOKEN_AUDIENCE = 'tldraw-sync'

export interface RoomClaims {
	userId: string
	roomId: string
	readonly: boolean
}

export async function verifyRoomToken(
	token: string | null,
	secret: string
): Promise<RoomClaims | null> {
	if (!token) return null
	try {
		const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), {
			algorithms: ['HS256'],
			audience: ROOM_TOKEN_AUDIENCE,
			requiredClaims: ['exp', 'sub'],
		})
		if (typeof payload.room !== 'string') return null
		return { userId: payload.sub!, roomId: payload.room, readonly: payload.readonly === true }
	} catch {
		return null
	}
}

export function getBearerToken(request: Request): string | null {
	const header = request.headers.get('authorization')
	return header?.startsWith('Bearer ') ? header.slice('Bearer '.length) : null
}
