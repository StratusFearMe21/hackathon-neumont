# sync-worker

Cloudflare Worker for tldraw multiplayer whiteboards. Each room is one Durable Object
(`idFromName(roomId)`), and the document is stored in that object's SQLite storage.
Image and video uploads go to R2. Adapted from tldraw's `tldraw-sync-cloudflare` template.
The main addition is the room-token check.

## Routes

| Route | Auth | Purpose |
| --- | --- | --- |
| `GET /connect/:roomId?token=…` (WebSocket) | room token for that room | tldraw sync. `readonly: true` makes the session view-only |
| `POST /uploads/:uploadId` | `Authorization: Bearer <token>`, writable | upload an image or video (25MB max) |
| `GET /uploads/:uploadId` | none (ids are random) | serve an asset |
| `GET /unfurl?url=…` | `Authorization: Bearer <token>` | link preview for bookmark shapes |
| `GET /health` | none | |

## Room tokens

The Next.js app decides who can join a room and signs a short-lived JWT with `ROOM_TOKEN_SECRET`.
The Worker only checks it when a client connects, so a 5-minute expiry won't cut off a
longer session.

```ts
// apps/web/lib/room-token.ts (server only)
import { SignJWT } from 'jose'

export function signRoomToken(userId: string, roomId: string, readonly = false) {
	return new SignJWT({ room: roomId, readonly })
		.setProtectedHeader({ alg: 'HS256' })
		.setSubject(userId)
		.setAudience('tldraw-sync')
		.setExpirationTime('5m')
		.sign(new TextEncoder().encode(process.env.ROOM_TOKEN_SECRET))
}
```

On the client, make `uri` async so every reconnect fetches a fresh token:

```tsx
const SYNC_URL = process.env.NEXT_PUBLIC_SYNC_URL!
const getToken = () => fetch(`/api/rooms/${roomId}/token`).then((r) => r.json()).then((r) => r.token)

const store = useSync({
	uri: async () => `${SYNC_URL}/connect/${roomId}?token=${await getToken()}`,
	assets: {
		async upload(_asset, file) {
			const id = `${uniqueId()}-${file.name}`.replace(/[^a-zA-Z0-9.]/g, '-')
			const res = await fetch(`${SYNC_URL}/uploads/${id}`, {
				method: 'POST',
				body: file,
				headers: { authorization: `Bearer ${await getToken()}`, 'content-type': file.type },
			})
			if (!res.ok) throw new Error(`Upload failed: ${res.statusText}`)
			return { src: `${SYNC_URL}/uploads/${id}` }
		},
		resolve: (asset) => asset.props.src,
	},
})
```

## Local dev

```sh
npm install
npm run dev                 # http://localhost:8787, uses .dev.vars for ROOM_TOKEN_SECRET
npm run test-token -- demo  # prints a token for room "demo" (add `readonly` for view-only)
```

Use the same `ROOM_TOKEN_SECRET` in `apps/web/.env.local` and set
`NEXT_PUBLIC_SYNC_URL=http://localhost:8787`.

## Smoke test

`npm run smoke` runs two WebSocket clients against `npm run dev`. It checks that bad tokens
are rejected, that one client's change reaches the other, that read-only sessions can't
write, and that a new client loads the saved room. To test production, pass the deployed
URL along with the deployed secret:

```sh
ROOM_TOKEN_SECRET="$(terraform -chdir=../../infra output -raw room_token_secret)" \
  npm run smoke -- https://coachroom-sync.<subdomain>.workers.dev
```

## Deploy

`npm run build` bundles the Worker to `dist/index.js`. Then run `terraform apply` in `infra/`,
which uploads the bundle with its bindings and secret. Don't use `wrangler deploy` as well, or
Terraform and Wrangler will overwrite each other.
