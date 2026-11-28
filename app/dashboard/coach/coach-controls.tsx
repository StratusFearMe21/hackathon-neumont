"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { CoachStatus, QueueEntry } from "@/lib/dashboard/types";
import { StatusBadge } from "../status-badge";
import styles from "../dashboard.module.css";

const statuses: { value: CoachStatus; label: string }[] = [
  { value: "live", label: "Live" },
  { value: "busy", label: "In a session" },
  { value: "offline", label: "Offline" },
];

const timeFormat = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: "America/Denver",
});

export function CoachControls({
  coachName,
  initialStatus,
  queue,
}: {
  coachName: string;
  initialStatus: CoachStatus;
  queue: QueueEntry[];
}) {
  const router = useRouter();
  const [status, setStatus] = useState(initialStatus);

  function openRoom() {
    setStatus("busy");
    router.push(`/calls/${crypto.randomUUID()}`);
  }

  return (
    <div className={styles.stack}>
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <h3>{coachName}</h3>
          <StatusBadge status={status} />
        </div>
        <fieldset className={styles.segmented}>
          <legend>Status</legend>
          {statuses.map((option) => (
            <label key={option.value}>
              <input
                type="radio"
                name="status"
                value={option.value}
                checked={status === option.value}
                onChange={() => setStatus(option.value)}
              />
              {option.label}
            </label>
          ))}
        </fieldset>
        <div>
          <button type="button" className={styles.primaryButton} onClick={openRoom}>
            Open room
          </button>
        </div>
      </div>
      <div className={styles.card}>
        <h3>Queue ({queue.length})</h3>
        {queue.length === 0 ? (
          <p className={styles.subtle}>No students waiting.</p>
        ) : (
          <ol className={styles.queue}>
            {queue.map((entry) => (
              <li key={entry.id}>
                <div>
                  <strong>{entry.studentName}</strong>
                  <span className={styles.subtle}>
                    {" · "}
                    {entry.topic} · joined{" "}
                    <time dateTime={entry.joinedAt}>{timeFormat.format(new Date(entry.joinedAt))}</time>
                  </span>
                  <p>{entry.question}</p>
                </div>
                <button
                  type="button"
                  className={styles.button}
                  onClick={openRoom}
                  disabled={status === "offline"}
                >
                  Start session
                </button>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
