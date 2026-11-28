"use client";

import { useActionState } from "react";
import { MAX_CLASS_CODE_LENGTH } from "@/lib/class-codes";
import { updateClassCode } from "./actions";
import styles from "../dashboard.module.css";

export function ClassCodeRegistrations({ classCodes }: { classCodes: string[] | null }) {
  const [result, action, pending] = useActionState(updateClassCode, null);

  return (
    <section aria-labelledby="class-codes-heading" className={styles.card}>
      <h2 id="class-codes-heading">Class codes</h2>
      {classCodes === null ? (
        <p role="alert">Could not load your class codes. Try reloading the page.</p>
      ) : (
        <>
          <form action={action} className={styles.form}>
            <input type="hidden" name="operation" value="add" />
            <label htmlFor="coach-class-code">Class code</label>
            <div className={styles.classCodeInput}>
              <input id="coach-class-code" name="classCode" type="text" maxLength={MAX_CLASS_CODE_LENGTH} required />
              <button type="submit" className={styles.primaryButton} disabled={pending}>Add class code</button>
            </div>
          </form>
          {classCodes.length === 0 ? (
            <p className={styles.subtle}>You haven’t registered for any class codes yet.</p>
          ) : (
            <ul className={styles.rows} aria-label="Registered class codes">
              {classCodes.map((classCode) => (
                <li key={classCode}>
                  <strong className={styles.classCode}>{classCode}</strong>
                  <form action={action}>
                    <input type="hidden" name="operation" value="remove" />
                    <input type="hidden" name="classCode" value={classCode} />
                    <button type="submit" className={styles.button} disabled={pending} aria-label={`Remove ${classCode}`}>
                      Remove
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          )}
          {pending ? <p role="status">Saving…</p> : result && (
            <p role={result.error ? "alert" : "status"}>{result.message}</p>
          )}
        </>
      )}
    </section>
  );
}
