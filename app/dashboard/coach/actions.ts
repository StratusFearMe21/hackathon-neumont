"use server";

import { refresh } from "next/cache";
import { auth } from "@/lib/auth/server";
import { MAX_CLASS_CODE_LENGTH, normalizeClassCode } from "@/lib/class-codes";
import { registerCoachClassCode, removeCoachClassCode } from "@/lib/dashboard/coach-class-codes";
import { getUserRole } from "@/lib/dashboard/roles";

type ClassCodeResult = { message: string; error?: true };

export async function updateClassCode(_previous: ClassCodeResult | null, fields: FormData): Promise<ClassCodeResult> {
  const operation = fields.get("operation");
  if (operation !== "add" && operation !== "remove") {
    return { message: "Choose whether to add or remove a class code.", error: true };
  }

  const classCode = normalizeClassCode(fields.get("classCode"));
  if (!classCode) {
    return { message: `Enter a class code of 1 to ${MAX_CLASS_CODE_LENGTH} printable characters.`, error: true };
  }

  const { data: session, error } = await auth.getSession({
    query: { disableCookieCache: "true" },
  });
  if (error || !session?.user) {
    return { message: "Sign in again to manage your class codes.", error: true };
  }

  try {
    const coachId = session.user.id;
    if (await getUserRole(coachId) !== "coach") {
      return { message: "Only coaches can manage class code registrations.", error: true };
    }

    let message: string;
    if (operation === "add") {
      const added = await registerCoachClassCode(coachId, classCode);
      message = added ? `Registered for ${classCode}.` : `You’re already registered for ${classCode}.`;
    } else {
      const removed = await removeCoachClassCode(coachId, classCode);
      message = removed ? `Removed ${classCode}.` : `You don’t have a registration for ${classCode}.`;
    }
    refresh();
    return { message };
  } catch (error) {
    console.error("Class code registration update failed", error);
    return { message: "Could not update your class codes. Try again.", error: true };
  }
}
