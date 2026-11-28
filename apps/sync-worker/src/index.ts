import { handleUnfurlRequest } from 'cloudflare-workers-unfurl'
import { AutoRouter, error, IRequest } from 'itty-router'
import { handleAssetDownload, handleAssetUpload } from './assets'
import { getBearerToken, verifyRoomToken } from './auth'
import { READONLY_HEADER } from './TldrawDurableObject'

export { TldrawDurableObject } from './TldrawDurableObject'

// Room ids come from the app (e.g. a coaching session id) and become Durable Object names.
const ROOM_ID = /^[A-Za-z0-9_-]{1,128}$/
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024

type Handler = (request: IRequest, env: Env, ctx: ExecutionContext) => unknown

function allowedOrigin(request: Request, env: Env): string | null {
	const origin = request.headers.get('origin')
	if (!origin) return null
	return env.ALLOWED_ORIGINS.split(',').some((o) => o.trim() === origin) ? origin : null
}

const preflight: Handler = (request, env) => {
	if (request.method !== 'OPTIONS') return
	const origin = allowedOrigin(request, env)
	if (!origin) return new Response(null, { status: 403 })
	return new Response(null, {
		status: 204,
		headers: {
			'access-control-allow-origin': origin,
			'access-control-allow-methods': 'GET, POST, OPTIONS',
			'access-control-allow-headers': 'authorization, content-type',
			'access-control-max-age': '86400',
			vary: 'origin',
		},
	})
}

function withCors(response: Response, request: IRequest, env: Env) {
	// WebSocket upgrades don't use CORS, and asset downloads set their own (cached) headers.
	if (response.status === 101 || response.headers.has('access-control-allow-origin')) {
		return response
	}
	const origin = allowedOrigin(request, env)
	if (!origin) return response
	const corsResponse = new Response(response.body, response)
	corsResponse.headers.set('access-control-allow-origin', origin)
	corsResponse.headers.append('vary', 'origin')
	return corsResponse
}

// GET /connect/:roomId?token=...&sessionId=...
// Browsers can't set headers on a WebSocket, so the room token comes in the query string.
const connectToRoom: Handler = async (request, env) => {
	const { roomId } = request.params
	if (!ROOM_ID.test(roomId)) return error(400, 'Invalid room id')
	if (request.headers.get('upgrade') !== 'websocket') return error(426, 'Expected WebSocket')

	const url = new URL(request.url)
	const claims = await verifyRoomToken(url.searchParams.get('token'), env.ROOM_TOKEN_SECRET)
	if (!claims || claims.roomId !== roomId) return error(403, 'Invalid room token')
	url.searchParams.delete('token')

	const headers = new Headers(request.headers)
	headers.set(READONLY_HEADER, claims.readonly ? '1' : '0')

	// Every connection for the same roomId lands on the same Durable Object instance.
	const room = env.TLDRAW_DURABLE_OBJECT.get(env.TLDRAW_DURABLE_OBJECT.idFromName(roomId))
	return room.fetch(url, { headers })
}

// Uploads and link unfurling take the same room token as an `Authorization: Bearer` header.
const requireToken: Handler = async (request, env) => {
	const claims = await verifyRoomToken(getBearerToken(request), env.ROOM_TOKEN_SECRET)
	if (!claims) return error(401, 'Missing or invalid room token')
	if (request.method === 'POST' && claims.readonly) return error(403, 'Read-only token')
}

const limitUploadSize: Handler = (request) => {
	const length = Number(request.headers.get('content-length'))
	if (!length || length > MAX_UPLOAD_BYTES) return error(413, 'Upload must be under 25MB')
}

const router = AutoRouter<IRequest, [env: Env, ctx: ExecutionContext]>({
	before: [preflight],
	finally: [withCors],
	catch: (e) => {
		console.error(e)
		return error(e)
	},
})
	.get('/health', () => ({ ok: true }))
	.get('/connect/:roomId', connectToRoom)
	.post('/uploads/:uploadId', requireToken, limitUploadSize, handleAssetUpload)
	// Asset URLs end up inside the shared document, so downloads stay public. Upload ids are
	// random, so they aren't guessable.
	.get('/uploads/:uploadId', handleAssetDownload)
	.get('/unfurl', requireToken, (request) => handleUnfurlRequest(request))
	.all('*', () => error(404))

export default {
	fetch: router.fetch,
} satisfies ExportedHandler<Env>
