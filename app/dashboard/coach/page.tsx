import { Suspense } from "react";
import { getCoach, getCoaches, getQueue, getTranscripts } from "@/lib/dashboard/data";
import { requireDashboardUser } from "@/lib/dashboard/session";
import { TranscriptCard } from "../transcript-card";
import { CoachControls } from "./coach-controls";
import styles from "../dashboard.module.css";

// Until accounts carry a coach profile, every signed-in user acts as this
// sample coach.
const demoCoachId = "c-ava";

export default function CoachDashboard() {
  return (
    <main className={styles.main}>
      <h1>Coach dashboard</h1>
      <Suspense fallback={<p>Loading your dashboard…</p>}>
        <CoachContent />
      </Suspense>
    </main>
  );
}

async function CoachContent() {
  const user = await requireDashboardUser("coach");
  if (!user) {
    return <p role="alert">Unable to verify your session. Try reloading the page.</p>;
  }

  const [coach, coaches, queue, mine, others] = await Promise.all([
    getCoach(demoCoachId),
    getCoaches(),
    getQueue(),
    getTranscripts({ coachId: demoCoachId }),
    getTranscripts({ excludeCoachId: demoCoachId }),
  ]);
  const coachNames = new Map(coaches.map((entry) => [entry.id, entry.name]));

  return (
    <div className={styles.columns}>
      <section aria-labelledby="live-heading" className={styles.stack}>
        <h2 id="live-heading">Live coaching</h2>
        <CoachControls
          coachName={user.name || user.email}
          initialStatus={coach?.status ?? "offline"}
          queue={queue}
        />
      </section>
      <div className={styles.stack}>
        <section aria-labelledby="mine-heading" className={styles.stack}>
          <h2 id="mine-heading">Your past sessions</h2>
          {mine.map((transcript) => (
            <TranscriptCard key={transcript.id} transcript={transcript} coachName={coach?.name ?? "You"} />
          ))}
        </section>
        <section aria-labelledby="others-heading" className={styles.stack}>
          <h2 id="others-heading">From other coaches</h2>
          {others.map((transcript) => (
            <TranscriptCard
              key={transcript.id}
              transcript={transcript}
              coachName={coachNames.get(transcript.coachId) ?? "Coach"}
            />
          ))}
        </section>
      </div>
    </div>
  );
}
