"use client";

import { useState, type SubmitEvent } from "react";
import type { Coach } from "@/lib/dashboard/types";
import { StatusBadge } from "../status-badge";
import styles from "../dashboard.module.css";

const topics = ["React", "Next.js", "SQL", "Algorithms", "Java", "Docker", "Git", "Other"];
const minutesPerStudent = 5;

type QueueTicket = { topic: string; question: string; position: number };

export function QueuePanel({
  studentName,
  waitingAhead,
  coaches,
}: {
  studentName: string;
  waitingAhead: number;
  coaches: Coach[];
}) {
  const [ticket, setTicket] = useState<QueueTicket>();
  const liveCoaches = coaches.filter((coach) => coach.status === "live");

  function joinQueue(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setTicket({
      topic: String(fields.get("topic") ?? "Other"),
      question: String(fields.get("question") ?? "").trim(),
      position: waitingAhead + 1,
    });
  }

  return (
    <div className={styles.stack}>
      <div className={styles.card}>
        {ticket ? (
          <div className={styles.stack} role="status">
            <p className={styles.eyebrow}>You&apos;re in the queue</p>
            <p className={styles.bigNumber}>#{ticket.position}</p>
            <p>
              About {ticket.position * minutesPerStudent} min wait for help with{" "}
              <strong>{ticket.topic}</strong>. A coach will open a room and you&apos;ll be invited.
            </p>
            {ticket.question && <p className={styles.subtle}>“{ticket.question}”</p>}
            <div>
              <button type="button" className={styles.button} onClick={() => setTicket(undefined)}>
                Leave queue
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={joinQueue} className={styles.form}>
            <p>
              Hi {studentName}. {waitingAhead} {waitingAhead === 1 ? "student is" : "students are"} waiting
              and {liveCoaches.length} {liveCoaches.length === 1 ? "coach is" : "coaches are"} live.
            </p>
            <label>
              Topic
              <select name="topic" defaultValue="React">
                {topics.map((topic) => (
                  <option key={topic}>{topic}</option>
                ))}
              </select>
            </label>
            <label>
              What do you need help with?
              <textarea name="question" rows={3} placeholder="Describe the problem or paste the error" />
            </label>
            <div>
              <button type="submit" className={styles.primaryButton} disabled={liveCoaches.length === 0}>
                Join queue
              </button>
            </div>
          </form>
        )}
      </div>
      <div className={styles.card}>
        <h3>Coaches</h3>
        <ul className={styles.rows}>
          {coaches.map((coach) => (
            <li key={coach.id}>
              <span>
                {coach.name}
                <span className={styles.subtle}> · {coach.specialties.join(", ")}</span>
              </span>
              <StatusBadge status={coach.status} />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
