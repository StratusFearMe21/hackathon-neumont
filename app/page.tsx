import Link from "next/link";
import { Suspense } from "react";
import { magicLinkRequiresAccount } from "@/lib/assignment-guest";
import { isMagicLinkId } from "@/lib/magic-links";
import { AuthForm } from "./auth-form";

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <main className="account-panel">
      <h1>Hackathon</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <HomeAuthForm searchParams={searchParams} />
      </Suspense>
      <Link href="/account" className="account-link" prefetch={false}>
        Go to your account
      </Link>
    </main>
  );
}

async function HomeAuthForm({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const { magicLink } = await searchParams;
  const startWithSignUp = magicLinkRequiresAccount && typeof magicLink === "string" && isMagicLinkId(magicLink);
  return <AuthForm key={startWithSignUp ? magicLink : undefined} startWithSignUp={startWithSignUp} />;
}
