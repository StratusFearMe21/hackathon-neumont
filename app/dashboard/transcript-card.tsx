import type { Transcript } from "@/lib/dashboard/types";
import styles from "./dashboard.module.css";

const dateFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "America/Denver",
});

export function TranscriptCard({
  transcript,
  coachName,
}: {
  transcript: Transcript;
  coachName: string;
}) {
  return (
    <article className={styles.card}>
      <header className={styles.cardHeader}>
        <h3>{transcript.title}</h3>
        <span className={styles.subtle}>
          <time dateTime={transcript.startedAt}>{dateFormat.format(new Date(transcript.startedAt))}</time>
          {" · "}
          {transcript.durationMinutes} min
        </span>
      </header>
      <p className={styles.subtle}>
        {coachName} with {transcript.studentName}
        {transcript.assignment && <> · {transcript.assignment}</>}
      </p>
      <ul className={styles.tags} aria-label="Topics">
        {transcript.topics.map((topic) => (
          <li key={topic}>{topic}</li>
        ))}
      </ul>
      <p>{transcript.summary}</p>
      {transcript.actionItems.length > 0 && (
        <>
          <h4>Next steps</h4>
          <ul className={styles.list}>
            {transcript.actionItems.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </>
      )}
      <details>
        <summary>Transcript excerpt</summary>
        <dl className={styles.excerpt}>
          {transcript.excerpt.map((line, index) => (
            <div key={index}>
              <dt>{line.speaker}</dt>
              <dd>{line.text}</dd>
            </div>
          ))}
        </dl>
      </details>
    </article>
  );
}
