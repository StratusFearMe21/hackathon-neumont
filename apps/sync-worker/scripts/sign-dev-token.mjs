// Prints a room token for local testing: npm run test-token -- <roomId> [readonly]
import { readFileSync } from 'node:fs'
import { SignJWT } from 'jose'

const [roomId = 'demo-room', mode] = process.argv.slice(2)
const secret =
	process.env.ROOM_TOKEN_SECRET ??
	readFileSync(new URL('../.dev.vars', import.meta.url), 'utf8').match(
		/^ROOM_TOKEN_SECRET\s*=\s*"?([^"\n]+)"?/m
	)?.[1]

if (!secret) throw new Error('Set ROOM_TOKEN_SECRET or add it to .dev.vars')

const token = await new SignJWT({ room: roomId, readonly: mode === 'readonly' })
	.setProtectedHeader({ alg: 'HS256' })
	.setSubject('dev-user')
	.setAudience('tldraw-sync')
	.setExpirationTime('1h')
	.sign(new TextEncoder().encode(secret))

console.log(token)
