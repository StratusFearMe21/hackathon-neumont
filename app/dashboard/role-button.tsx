"use client";

import { useActionState } from "react";
import { updateRole } from "./actions";
import styles from "./dashboard.module.css";

export function RoleButton({ userId, grant, label }: { userId: string; grant: boolean; label: string }) {
  const [error, action, pending] = useActionState(updateRole, null);

  return (
    <form action={action} className={styles.roleForm}>
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="grant" value={String(grant)} />
      <button type="submit" disabled={pending} className={grant ? styles.primaryButton : styles.button}>
        {pending ? "Saving…" : label}
      </button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
