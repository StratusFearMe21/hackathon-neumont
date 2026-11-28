import { Suspense } from "react";
import { requireDashboardUser } from "@/lib/dashboard/session";
import { ManageRoles } from "../manage-roles";
import styles from "../dashboard.module.css";

export default function AdminDashboard() {
  return (
    <main className={styles.main}>
      <h1>Admin dashboard</h1>
      <Suspense fallback={<p>Loading users…</p>}>
        <AdminContent />
      </Suspense>
    </main>
  );
}

async function AdminContent() {
  const user = await requireDashboardUser("admin");
  if (!user) {
    return <p role="alert">Unable to verify your session. Try reloading the page.</p>;
  }

  return (
    <section aria-labelledby="faculty-heading" className={styles.stack}>
      <h2 id="faculty-heading">Faculty</h2>
      <p className={styles.subtle}>
        Make a user faculty so they can see program metrics and choose coaches.
      </p>
      <ManageRoles actor="admin" />
    </section>
  );
}
