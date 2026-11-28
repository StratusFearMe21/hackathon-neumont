import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { auth } from "@/lib/auth/server";

// Returns the signed-in user, redirects to sign-in when there is none, or
// returns null when the session could not be verified.
export async function getDashboardUser() {
  await connection();
  const { data: session, error } = await auth.getSession();
  if (error) {
    return null;
  }
  if (!session?.user) {
    redirect("/");
  }
  return session.user;
}
