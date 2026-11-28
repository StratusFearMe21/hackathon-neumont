"use client";

import { useState } from "react";
import { enableCoachRingtone, saveCoachCallPreference, useCoachCallPreference } from "@/app/coach-call-preferences";
import { sendCallCommand } from "@/lib/assignment-calls";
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
  coachId,
  coachName,
  queue,
}: {
  coachId: string;
  coachName: string;
  queue: QueueEntry[];
}) {
  const preference = useCoachCallPreference();
  const status = preference?.coachId === coachId ? preference.status : "offline";
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function changeStatus(next: CoachStatus) {
    if (next === "live") enableCoachRingtone();
    setSaving(true);
    setError("");
    try {
      await sendCallCommand("/api/coach-calls", { action: "status", coachId, status: next });
      saveCoachCallPreference(coachId, next);
      return true;
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not update your coach status.");
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function openRoom() {
    if (await changeStatus("busy")) {
      window.location.assign(new URL(`/calls/${crypto.randomUUID()}`, window.location.origin).href);
    }
  }

  return (
    <div className={styles.stack}>
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <h3>{coachName}</h3>
          <StatusBadge status={status} />
        </div>
        <fieldset className={styles.segmented} disabled={saving}>
          <legend>Status</legend>
          {statuses.map((option) => (
            <label key={option.value}>
              <input
                type="radio"
                name="status"
                value={option.value}
                checked={status === option.value}
                onChange={() => void changeStatus(option.value)}
              />
              {option.label}
            </label>
          ))}
        </fieldset>
        {error && <p role="alert">{error}</p>}
        <div>
          <button type="button" className={styles.primaryButton} onClick={() => void openRoom()} disabled={saving}>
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
                  onClick={() => void openRoom()}
                  disabled={status === "offline" || saving}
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
