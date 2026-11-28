import { Suspense } from "react";
import { getCoaches, getQueue, getTranscripts } from "@/lib/dashboard/data";
import { requireDashboardUser } from "@/lib/dashboard/session";
import { TranscriptCard } from "../transcript-card";
import { QueuePanel } from "./queue-panel";
import styles from "../dashboard.module.css";

// Until accounts carry a student profile, every signed-in user sees this
// sample student's history.
const demoStudentName = "Maya P.";

export default function StudentDashboard() {
  return (
    <main className={styles.main}>
      <h1>Student dashboard</h1>
      <Suspense fallback={<p>Loading your dashboard…</p>}>
        <StudentContent />
      </Suspense>
    </main>
  );
}

async function StudentContent() {
  const user = await requireDashboardUser("student");
  if (!user) {
    return <p role="alert">Unable to verify your session. Try reloading the page.</p>;
  }

  const [coaches, queue, transcripts] = await Promise.all([
    getCoaches(),
    getQueue(),
    getTranscripts({ studentName: demoStudentName }),
  ]);
  const coachNames = new Map(coaches.map((coach) => [coach.id, coach.name]));

  return (
    <div className={styles.columns}>
      <section aria-labelledby="queue-heading" className={styles.stack}>
        <h2 id="queue-heading">Get help</h2>
        <QueuePanel
          studentName={user.name || user.email}
          waitingAhead={queue.length}
          coaches={coaches.map(({ id, name, status, specialties }) => ({ id, name, status, specialties }))}
        />
      </section>
      <section aria-labelledby="history-heading" className={styles.stack}>
        <h2 id="history-heading">Your past sessions</h2>
        {transcripts.length === 0 ? (
          <p className={styles.subtle}>No sessions yet. Join the queue to meet a coach.</p>
        ) : (
          transcripts.map((transcript) => (
            <TranscriptCard
              key={transcript.id}
              transcript={transcript}
              coachName={coachNames.get(transcript.coachId) ?? "Coach"}
            />
          ))
        )}
      </section>
    </div>
  );
}
