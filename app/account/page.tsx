import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { auth } from "@/lib/auth/server";
import { readPostgresTime } from "@/lib/db";
import { SignOutButton } from "./sign-out-button";
import { StartCallButton } from "./start-call-button";

export default function AccountPage() {
  return (
    <main className="account-panel">
      <h1>Your account</h1>
      <Suspense fallback={<p>Loading your account…</p>}>
        <Account />
      </Suspense>
    </main>
  );
}

async function Account() {
  await connection();
  const { data: session, error } = await auth.getSession();
  if (error) {
    return <p role="alert">Unable to verify your session. Try reloading the page.</p>;
  }
  if (!session?.user) {
    redirect("/");
  }

  return (
    <div className="account-stack">
      <p>
        Signed in as <strong>{session.user.email}</strong>
      </p>
      <PostgresStatus />
      <Link href="/dashboard">Open your dashboard</Link>
      <StartCallButton />
      <SignOutButton />
    </div>
  );
}

async function PostgresStatus() {
  const databaseTime = await readPostgresTime().catch((error) => {
    console.error("Postgres connection check failed", error);
    return null;
  });
  if (!databaseTime) {
    return <p role="alert">Postgres is unavailable. Try reloading the page.</p>;
  }

  return (
    <p>
      Postgres connected. Database time{" "}
      <time dateTime={databaseTime}>{databaseTime}</time>
    </p>
  );
}
