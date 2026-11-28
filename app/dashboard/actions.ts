"use server";

import { refresh } from "next/cache";
import { auth } from "@/lib/auth/server";
import { changeRole, getUserRole } from "@/lib/dashboard/roles";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function updateRole(_previous: string | null, fields: FormData) {
  const targetId = String(fields.get("userId") ?? "");
  const grant = fields.get("grant") === "true";
  if (!uuidPattern.test(targetId)) {
    return "Unknown user.";
  }

  const { data: session, error } = await auth.getSession({
    query: { disableCookieCache: "true" },
  });
  if (error || !session?.user) {
    return "Sign in again to change roles.";
  }

  try {
    const role = await getUserRole(session.user.id);
    const message = await changeRole({ id: session.user.id, role }, targetId, grant);
    if (!message) {
      refresh();
    }
    return message;
  } catch (error) {
    console.error("Role change failed", error);
    return "Could not change the role. Try again.";
  }
}
