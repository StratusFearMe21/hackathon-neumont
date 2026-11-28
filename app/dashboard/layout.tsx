import Link from "next/link";
import { DashboardNav } from "./dashboard-nav";
import styles from "./dashboard.module.css";

export const metadata = {
  title: "Dashboard | Hackathon",
};

export default function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  return (
    <div className={styles.shell}>
      <header className={styles.topbar}>
        <Link href="/dashboard" className={styles.brand}>
          Coaching
        </Link>
        <DashboardNav />
        <Link href="/account" prefetch={false} className={styles.subtle}>
          Account
        </Link>
      </header>
      {children}
    </div>
  );
}
