import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { auth } from "@/lib/auth/server";
import { getUserRole } from "./roles";
import type { Role } from "./types";

// Returns the signed-in user with their role, redirects to sign-in when there
// is none, or returns null when the session or role could not be verified.
export async function getDashboardUser() {
  await connection();
  const { data: session, error } = await auth.getSession();
  if (error) {
    return null;
  }
  if (!session?.user) {
    redirect("/");
  }

  const role = await getUserRole(session.user.id).catch((error) => {
    console.error("Role lookup failed", error);
    return null;
  });
  return role ? { ...session.user, role } : null;
}

// Like getDashboardUser, but sends the user to their own dashboard when the
// page belongs to another role.
export async function requireDashboardUser(role: Role) {
  const user = await getDashboardUser();
  if (user && user.role !== role) {
    redirect(`/dashboard/${user.role}`);
  }
  return user;
}
