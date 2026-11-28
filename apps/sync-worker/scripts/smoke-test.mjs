// End-to-end check of the sync Worker: npm run smoke -- [baseUrl]
// Defaults to `wrangler dev` (http://localhost:8787). For production, pass the workers.dev URL and
// set ROOM_TOKEN_SECRET to the deployed secret (terraform -chdir=../../infra output -raw room_token_secret).
import { readFileSync } from 'node:fs'
import { getTlsyncProtocolVersion } from '@tldraw/sync-core'
import { createTLSchema } from '@tldraw/tlschema'
import { SignJWT } from 'jose'

const base = (process.argv[2] ?? 'http://localhost:8787').replace(/\/$/, '')
const wsBase = base.replace(/^http/, 'ws')
const secret =
	process.env.ROOM_TOKEN_SECRET ??
	readFileSync(new URL('../.dev.vars', import.meta.url), 'utf8').match(
		/^ROOM_TOKEN_SECRET\s*=\s*"?([^"\n]+)"?/m
	)?.[1]
if (!secret) throw new Error('Set ROOM_TOKEN_SECRET or add it to .dev.vars')

const schema = createTLSchema().serialize()
const roomId = `smoke-${Date.now()}`
const pageId = 'page:smoke'

function sign(room, { readonly = false, key = secret } = {}) {
	return new SignJWT({ room, readonly })
		.setProtectedHeader({ alg: 'HS256' })
		.setSubject('smoke-test')
		.setAudience('tldraw-sync')
		.setExpirationTime('5m')
		.sign(new TextEncoder().encode(key))
}

function connect(room, token) {
	return new Promise((resolve, reject) => {
		const url = `${wsBase}/connect/${room}?sessionId=${crypto.randomUUID()}` + (token ? `&token=${token}` : '')
		const ws = new WebSocket(url)
		const events = []
		const waiters = []
		const timer = setTimeout(() => reject(new Error('timed out waiting for connect')), 10_000)
		ws.onerror = () => {
			clearTimeout(timer)
			reject(new Error('upgrade refused'))
		}
		ws.onopen = () =>
			ws.send(
				JSON.stringify({
					type: 'connect',
					connectRequestId: crypto.randomUUID(),
					lastServerClock: 0,
					protocolVersion: getTlsyncProtocolVersion(),
					schema,
				})
			)
		ws.onmessage = ({ data }) => {
			const msg = JSON.parse(data)
			for (const event of msg.type === 'data' ? msg.data : [msg]) {
				if (event.type === 'connect') {
					clearTimeout(timer)
					resolve(client)
				}
				events.push(event)
				waiters.forEach((w) => w())
			}
		}
		let clientClock = 0
		const client = {
			ws,
			events,
			push: (diff) => ws.send(JSON.stringify({ type: 'push', clientClock: clientClock++, diff })),
			waitFor: (test, ms = 5000) =>
				new Promise((done) => {
					const check = () => {
						const hit = events.find(test)
						if (hit) done(hit)
						return hit
					}
					if (check()) return
					waiters.push(check)
					setTimeout(() => done(null), ms)
				}),
		}
	})
}

const results = []
async function check(name, fn) {
	try {
		await fn()
		results.push(true)
		console.log(`PASS  ${name}`)
	} catch (e) {
		results.push(false)
		console.log(`FAIL  ${name}: ${e.message}`)
	}
}
function assert(cond, message) {
	if (!cond) throw new Error(message)
}
async function refused(room, token) {
	const client = await connect(room, token).catch(() => null)
	client?.ws.close()
	return !client
}

console.log(`Testing ${base} (room ${roomId})\n`)

await check('GET /health', async () => {
	const res = await fetch(`${base}/health`)
	assert(res.ok, `status ${res.status}`)
})
await check('rejects a connection without a token', async () => {
	assert(await refused(roomId), 'connected without a token')
})
await check('rejects a token signed with the wrong secret', async () => {
	assert(await refused(roomId, await sign(roomId, { key: 'not-the-secret' })), 'connected')
})
await check('rejects a token for a different room', async () => {
	assert(await refused(roomId, await sign('some-other-room')), 'connected')
})

let a, b
await check('two clients connect to the same room', async () => {
	a = await connect(roomId, await sign(roomId))
	b = await connect(roomId, await sign(roomId))
})

await check("client B receives client A's change", async () => {
	assert(a && b, 'clients not connected')
	a.push({ [pageId]: ['put', { id: pageId, typeName: 'page', name: 'Smoke test', index: 'a9', meta: {} }] })
	const pushed = await a.waitFor((e) => e.type === 'push_result')
	assert(pushed?.action === 'commit', `push result: ${JSON.stringify(pushed?.action)}`)
	assert(await b.waitFor((e) => e.type === 'patch' && e.diff?.[pageId]), 'no patch reached client B')
})

await check("read-only client's change is not shared", async () => {
	const ro = await connect(roomId, await sign(roomId, { readonly: true }))
	const connectMsg = ro.events.find((e) => e.type === 'connect')
	assert(connectMsg.isReadonly === true, 'server did not mark the session read-only')
	const id = 'page:readonly'
	ro.push({ [id]: ['put', { id, typeName: 'page', name: 'Nope', index: 'b1', meta: {} }] })
	assert(!(await a.waitFor((e) => e.type === 'patch' && e.diff?.[id], 2000)), 'write reached client A')
	ro.ws.close()
})

await check('a new client loads the saved change', async () => {
	a?.ws.close()
	b?.ws.close()
	const c = await connect(roomId, await sign(roomId))
	const connectMsg = c.events.find((e) => e.type === 'connect')
	assert(connectMsg.diff?.[pageId], 'page missing from the room snapshot')
	c.ws.close()
})

const failed = results.filter((ok) => !ok).length
console.log(`\n${results.length - failed}/${results.length} passed`)
process.exit(failed ? 1 : 0)
