This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Neon

Run `npx neon@latest deploy` from the linked project to pull `DATABASE_URL` and
`NEON_AUTH_BASE_URL` into your local environment file. Add
`NEON_AUTH_COOKIE_SECRET` to the same file using the output of
`openssl rand -base64 32`. Keep these values server-side.

Use the home page to create an account or sign in. The protected `/account`
page verifies your Neon Auth session and displays the time returned by Postgres.

## Roles and dashboards

Signing in opens `/dashboard`, which sends each user to the dashboard for their
role. Every account starts as a student. Admins make users faculty from
`/dashboard/admin`, and faculty make students coaches from the **Choose
coaches** section of `/dashboard/faculty`.

Run the dashboard migrations on each Neon branch:

```bash
pnpm db:migrate
```

Coaches can view, add, and remove their registrations under **Class codes** in their dashboard.
Coaches and faculty can create a magic link for a class code, assignment name, and section from their dashboards.
By default, opening a magic link prompts the caller for their name and then rings live coaches registered for that class who have the site open.
Set the server-side variable `MAGIC_LINK_REQUIRE_ACCOUNT=true` to require callers to create an account or sign in before ringing a coach. Set it to `false` or leave it unset to use the name prompt.
The first coach to accept joins the caller in a private video call. Coaches can select **Live** again when they are ready for another call.

Admins use the Neon Auth admin role and are set by hand. Sign up the account,
then set its role to `admin` under **Auth → Users** in the Neon Console, or run
this SQL on the branch:

```sql
UPDATE neon_auth."user" SET role = 'admin' WHERE email = 'you@example.com';
```

## Video calls

Open your LiveKit Cloud project and copy its WebSocket URL from Project Settings.
Generate a project API key and secret, then add these server-side variables to
the existing, gitignored `.env.local` file.

```dotenv
LIVEKIT_URL=wss://your-project.livekit.cloud
LIVEKIT_API_KEY=your-project-api-key
LIVEKIT_API_SECRET=your-project-api-secret
```

Start the app, sign in, and select **Start video call** on `/account`. Copy
the invite link and send it to another user. Anyone with the link and a Neon
Auth session can join. Camera and microphone start off so each participant can
enable them after joining.

For Vercel, also set the three LiveKit variables alongside the required Neon
variables in the project environment and add the deployed HTTPS app origin to
Neon Auth's trusted domains before testing the call on two devices.

### Shared whiteboard

In a call, select **Show whiteboard for everyone** to open the shared tldraw
canvas. Edits and visibility sync over LiveKit, including for people who join
while the call is in progress. Hiding the whiteboard keeps its contents for the
rest of the call. The board resets once everyone leaves.

For production, set `NEXT_PUBLIC_TLDRAW_LICENSE_KEY` before building the app.
See the [tldraw license documentation](https://tldraw.dev/community/license).

### Shared call visuals

Participants share completed transcript lines with everyone connected to the call.
Press **V** or select **Create visual** to extract keyphrases from the recent
conversation in your browser. Select the suggested phrases to include or add your
own, then select **Generate visual**. Preview the concept map, illustration, and
worked example. Select **Share this visual** to open the shared whiteboard and
add your pick as editable shapes. Participants who join while the call is in
progress can see it on the board.

Set `CEREBRAS_API_KEY` in the server environment. For local development, export
the DistilBERT model to the default directory used by the app:

```bash
uv run --python 3.12 packages/distilbert/export_litert.py --output-dir packages/distilbert/litert-model
```

The production build exports the model if needed and stages it as static assets
for Vercel. To use an existing hosted export, set `NEXT_PUBLIC_DISTILBERT_MODEL_URL`
to its directory URL before building. If it uses a different origin, allow the
app origin via CORS. See the [DistilBERT package README](packages/distilbert/README.md)
for the model files.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
