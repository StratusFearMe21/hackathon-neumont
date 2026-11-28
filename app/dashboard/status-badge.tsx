import type { CoachStatus } from "@/lib/dashboard/types";
import styles from "./dashboard.module.css";

const labels: Record<CoachStatus, string> = {
  live: "Live",
  busy: "In a session",
  offline: "Offline",
};

export function StatusBadge({ status }: { status: CoachStatus }) {
  return (
    <span className={styles.status} data-status={status}>
      {labels[status]}
    </span>
  );
}
