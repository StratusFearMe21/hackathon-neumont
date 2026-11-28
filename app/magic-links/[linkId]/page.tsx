import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { magicLinkRequiresAccount } from "@/lib/assignment-guest";
import { auth } from "@/lib/auth/server";
import { getAssignmentLink } from "@/lib/dashboard/assignment-links";
import { isMagicLinkId } from "@/lib/magic-links";
import { AssignmentCallRequest, GuestAssignmentCall } from "./assignment-call";

export const metadata = {
  title: "Assignment details | Hackathon",
  robots: { index: false },
  referrer: "no-referrer",
};

export default function MagicLinkPage({ params }: PageProps<"/magic-links/[linkId]">) {
  return (
    <main className="account-panel">
      <h1>Assignment details</h1>
      <Suspense fallback={<p>Loading assignment details…</p>}>
        <AssignmentDetails params={params} />
      </Suspense>
    </main>
  );
}

async function AssignmentDetails({ params }: Pick<PageProps<"/magic-links/[linkId]">, "params">) {
  const { linkId } = await params;
  if (!isMagicLinkId(linkId)) notFound();

  await connection();
  if (magicLinkRequiresAccount) {
    const { data: session, error } = await auth.getSession();
    if (error) return <p role="alert">Could not verify your session. Reload to try again.</p>;
    if (!session?.user) redirect(`/?magicLink=${linkId}`);
  }

  const assignment = await getAssignmentLink(linkId).catch((error) => {
    console.error("Magic link lookup failed", error);
    return null;
  });
  if (assignment === null) return <p role="alert">Could not load the assignment. Reload to try again.</p>;
  if (!assignment) notFound();

  return (
    <div className="account-stack assignment-details">
      <h2>{assignment.assignmentName}</h2>
      <p><strong>Class code</strong> {assignment.classCode}</p>
      <p><strong>Section</strong> {assignment.section}</p>
      {magicLinkRequiresAccount ? (
        <>
          <AssignmentCallRequest key={linkId} linkId={linkId} />
          <Link href="/dashboard" prefetch={false}>Open your dashboard</Link>
        </>
      ) : <GuestAssignmentCall key={linkId} linkId={linkId} />}
    </div>
  );
}
