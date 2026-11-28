import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { auth } from "@/lib/auth/server";
import { isCallId } from "@/lib/calls";
import { VideoCall } from "./video-call";
import styles from "./call.module.css";
import "@livekit/components-styles";
import "visuals/style.css";

export const metadata = {
  title: "Video call | Hackathon",
  robots: { index: false },
  referrer: "no-referrer",
};

export default function CallPage({ params }: PageProps<"/calls/[roomId]">) {
  return (
    <main className={styles.panel}>
      <header className={styles.header}>
        <h1>Video call</h1>
        <a href="/account">Back to account</a>
      </header>
      <Suspense fallback={<p>Loading call…</p>}>
        <CallContent params={params} />
      </Suspense>
    </main>
  );
}

async function CallContent({ params }: Pick<PageProps<"/calls/[roomId]">, "params">) {
  const { roomId } = await params;
  if (!isCallId(roomId)) {
    notFound();
  }

  await connection();
  const { data: session, error } = await auth.getSession();
  if (error) {
    return <p role="alert">Could not verify your session. Reload to try again.</p>;
  }
  if (!session?.user) {
    redirect(`/?call=${roomId}`);
  }

  return <VideoCall roomId={roomId} />;
}
