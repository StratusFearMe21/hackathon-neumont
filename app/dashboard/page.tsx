import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getDashboardUser } from "@/lib/dashboard/session";
import styles from "./dashboard.module.css";

export default function DashboardHome() {
  return (
    <main className={styles.main}>
      <Suspense fallback={<p>Opening your dashboard…</p>}>
        <RedirectToRoleDashboard />
      </Suspense>
    </main>
  );
}

async function RedirectToRoleDashboard() {
  const user = await getDashboardUser();
  if (!user) {
    return <p role="alert">Unable to verify your session. Try reloading the page.</p>;
  }
  redirect(`/dashboard/${user.role}`);
}
