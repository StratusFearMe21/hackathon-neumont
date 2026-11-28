"use server";

import { auth } from "@/lib/auth/server";
import { normalizeClassCode } from "@/lib/class-codes";
import { saveAssignmentLink } from "@/lib/dashboard/assignment-links";
import { getUserRole } from "@/lib/dashboard/roles";
import { MAX_ASSIGNMENT_NAME_LENGTH, MAX_SECTION_LENGTH } from "@/lib/magic-links";

type CreateMagicLinkResult = { linkId: string } | { error: string };

function readLinkField(input: FormDataEntryValue | null, maxLength: number) {
  if (typeof input !== "string") return;
  const value = input.trim();
  if (value && value.length <= maxLength && !/\p{Cc}/u.test(value)) return value;
}

export async function createMagicLink(
  _previous: CreateMagicLinkResult | null,
  fields: FormData,
): Promise<CreateMagicLinkResult> {
  const classCode = normalizeClassCode(fields.get("classCode"));
  const assignmentName = readLinkField(fields.get("assignmentName"), MAX_ASSIGNMENT_NAME_LENGTH);
  const section = readLinkField(fields.get("section"), MAX_SECTION_LENGTH);
  if (!classCode || !assignmentName || !section) {
    return { error: "Enter a class code, assignment name, and section within the field limits." };
  }

  try {
    const { data: session, error } = await auth.getSession({
      query: { disableCookieCache: "true" },
    });
    if (error || !session?.user) return { error: "Sign in again to create a magic link." };

    const role = await getUserRole(session.user.id);
    if (role !== "coach" && role !== "faculty") {
      return { error: "Only coaches and faculty can create magic links." };
    }

    const linkId = await saveAssignmentLink(session.user.id, { classCode, assignmentName, section });
    return { linkId };
  } catch (error) {
    console.error("Magic link creation failed", error);
    return { error: "Could not create the magic link. Try again." };
  }
}
