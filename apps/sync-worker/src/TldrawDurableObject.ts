import {
	DurableObjectSqliteSyncWrapper,
	type SessionStateSnapshot,
	SQLiteSyncStorage,
	TLSocketRoom,
} from '@tldraw/sync-core'
import { createTLSchema, defaultShapeSchemas, TLRecord } from '@tldraw/tlschema'
import { DurableObject } from 'cloudflare:workers'
import { AutoRouter, error, IRequest } from 'itty-router'

// Set by the Worker after it verifies the room token. A DO is only reachable through its
// binding, so clients can't send this header themselves.
export const READONLY_HEADER = 'x-room-readonly'

// add custom shapes and bindings here if needed:
const schema = createTLSchema({
	shapes: { ...defaultShapeSchemas },
})

interface SocketAttachment {
	sessionId: string
	snapshot: SessionStateSnapshot | null
}

function getAttachment(ws: WebSocket): SocketAttachment | null {
	const attachment = ws.deserializeAttachment() as SocketAttachment | null
	return attachment?.sessionId ? attachment : null
}

// One instance per whiteboard room (the Worker routes with idFromName(roomId)). The document
// lives in this DO's SQLite storage, and WebSocket Hibernation lets idle rooms sleep without
// dropping connections. Adapted from tldraw's tldraw-sync-cloudflare template.
export class TldrawDurableObject extends DurableObject<Env> {
	private room: TLSocketRoom<TLRecord, void> | null = null
	/** Map sessionId → ws so onSessionSnapshot can serialize to the right socket. */
	private readonly sessionIdToWs = new Map<string, WebSocket>()

	constructor(ctx: DurableObjectState, env: Env) {
		super(ctx, env)
		// Answer the client's 5s pings at the platform level so they don't wake the DO.
		this.ctx.setWebSocketAutoResponse(
			new WebSocketRequestResponsePair('{"type":"ping"}', '{"type":"pong"}')
		)
	}

	private getOrCreateRoom(): TLSocketRoom<TLRecord, void> {
		if (!this.room) {
			const sql = new DurableObjectSqliteSyncWrapper(this.ctx.storage)
			const storage = new SQLiteSyncStorage<TLRecord>({ sql })

			this.room = new TLSocketRoom<TLRecord, void>({
				schema,
				storage,
				// Cloudflare keeps sockets alive via the auto-response above, so don't prune
				// sessions that only send pings.
				clientTimeout: Infinity,
				onSessionSnapshot: (sessionId, snapshot) => {
					const ws = this.sessionIdToWs.get(sessionId)
					if (ws) ws.serializeAttachment({ sessionId, snapshot })
				},
			})

			// Resume sessions that survived hibernation. The snapshot carries isReadonly, so
			// read-only viewers stay read-only after a wake-up.
			for (const ws of this.ctx.getWebSockets()) {
				const attachment = getAttachment(ws)
				if (!attachment?.snapshot) continue
				this.room.handleSocketResume({
					sessionId: attachment.sessionId,
					socket: ws,
					snapshot: attachment.snapshot,
				})
				this.sessionIdToWs.set(attachment.sessionId, ws)
			}
		}
		return this.room
	}

	private readonly router = AutoRouter({ catch: (e) => error(e) }).get(
		'/connect/:roomId',
		(request) => this.handleConnect(request)
	)

	fetch(request: Request): Response | Promise<Response> {
		return this.router.fetch(request)
	}

	async handleConnect(request: IRequest) {
		const sessionId = request.query.sessionId as string
		if (!sessionId) return error(400, 'Missing sessionId')
		const isReadonly = request.headers.get(READONLY_HEADER) === '1'

		const { 0: clientWebSocket, 1: serverWebSocket } = new WebSocketPair()
		this.ctx.acceptWebSocket(serverWebSocket)

		// Store sessionId right away so the socket can be identified after hibernation,
		// before the connect handshake completes.
		const attachment: SocketAttachment = { sessionId, snapshot: null }
		serverWebSocket.serializeAttachment(attachment)

		// Resume first: a cold boot that skipped the old socket would give this session a fresh
		// presence id, and the old one's presence would never be removed for other clients.
		const room = this.getOrCreateRoom()

		// A client reconnecting under the same session id can leave its old socket open. Clear that
		// socket's snapshot so a resume after hibernation can't pick it over this one.
		for (const ws of this.ctx.getWebSockets()) {
			if (ws !== serverWebSocket && getAttachment(ws)?.sessionId === sessionId) {
				ws.serializeAttachment(attachment)
			}
		}
		this.sessionIdToWs.set(sessionId, serverWebSocket)

		room.handleSocketConnect({ sessionId, socket: serverWebSocket, isReadonly })

		return new Response(null, { status: 101, webSocket: clientWebSocket })
	}

	// --- WebSocket Hibernation API handlers ---

	override async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
		const attachment = getAttachment(ws)
		if (!attachment) return

		// pass the socket so a superseded socket's in-flight messages can't corrupt the new one's
		this.getOrCreateRoom().handleSocketMessage(attachment.sessionId, message, ws)
	}

	override async webSocketClose(ws: WebSocket) {
		this.handleWebSocketEnd(ws, 'handleSocketClose')
	}

	override async webSocketError(ws: WebSocket) {
		this.handleWebSocketEnd(ws, 'handleSocketError')
	}

	private handleWebSocketEnd(ws: WebSocket, method: 'handleSocketClose' | 'handleSocketError') {
		const attachment = getAttachment(ws)
		if (!attachment) return

		if (this.sessionIdToWs.get(attachment.sessionId) === ws) {
			this.sessionIdToWs.delete(attachment.sessionId)
		}

		const room = this.getOrCreateRoom()

		// If the DO was hibernating, this session was never re-added to the room. Resume it
		// briefly so the room can broadcast presence removal to other clients.
		if (attachment.snapshot && !room.getSessionSnapshot(attachment.sessionId)) {
			room.handleSocketResume({
				sessionId: attachment.sessionId,
				socket: ws,
				snapshot: attachment.snapshot,
			})
		}

		room[method](attachment.sessionId, ws)
	}
}
