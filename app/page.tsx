import Link from "next/link";
import { AuthForm } from "./auth-form";

export default function Home() {
  return (
    <main className="account-panel">
      <h1>Hackathon</h1>
      <AuthForm />
      <Link href="/account" className="account-link" prefetch={false}>
        Go to your account
      </Link>
    </main>
  );
}
