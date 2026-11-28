import Link from "next/link";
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
        <Link href="/account" prefetch={false} className={styles.subtle}>
          Account
        </Link>
      </header>
      {children}
    </div>
  );
}
