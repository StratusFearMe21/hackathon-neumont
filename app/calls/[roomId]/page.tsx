import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { getCallParticipant } from "@/lib/call-participant";
import { getAssignmentRequestId, isCallId } from "@/lib/calls";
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
  const access = await getCallParticipant(roomId);
  if (access.status === "signed-out") {
    redirect(`/?call=${roomId}`);
  }
  if (access.status === "forbidden") {
    return <p role="alert">This call is only available to the caller and the coach who accepted it.</p>;
  }
  if (access.status !== "allowed") {
    return <p role="alert">Could not verify access to the call. Reload to try again.</p>;
  }

  return (
    <>
      <header className={styles.header}>
        <h1>Video call</h1>
        {!access.guest && <a href="/account">Back to account</a>}
      </header>
      <VideoCall roomId={roomId} autoJoin={Boolean(getAssignmentRequestId(roomId))} />
    </>
  );
}
