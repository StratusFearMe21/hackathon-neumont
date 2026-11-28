import Link from "next/link";
import styles from "./dashboard.module.css";

const roles = [
  {
    href: "/dashboard/student",
    title: "Student",
    description: "Join the queue for a live coach and review summaries of past sessions.",
  },
  {
    href: "/dashboard/coach",
    title: "Coach",
    description: "Go live, open a room for the next student, and review your transcripts and other coaches'.",
  },
  {
    href: "/dashboard/faculty",
    title: "Faculty",
    description: "Track coach metrics, the most asked questions, and the assignments students need help with.",
  },
] as const;

export default function DashboardHome() {
  return (
    <main className={styles.main}>
      <h1>Choose a dashboard</h1>
      <div className={styles.roleGrid}>
        {roles.map((role) => (
          <Link key={role.href} href={role.href} className={styles.roleCard}>
            <h2>{role.title}</h2>
            <p>{role.description}</p>
          </Link>
        ))}
      </div>
    </main>
  );
}
