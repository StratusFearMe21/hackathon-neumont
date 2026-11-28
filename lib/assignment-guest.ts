import "server-only";
import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { isRoomUuid } from "@/lib/calls";

export const magicLinkRequiresAccount = process.env.MAGIC_LINK_REQUIRE_ACCOUNT === "true";

function guestCookieName(callId: string) {
  return `assignment-guest-${callId}`;
}

export function hashGuestCallSecret(secret: string) {
  return createHash("sha256").update(secret).digest("hex");
}

export async function setGuestCallCookie(callId: string, secret: string) {
  (await cookies()).set(guestCookieName(callId), secret, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 24 * 60 * 60,
  });
}

export async function getGuestCallKey(callId: string) {
  if (magicLinkRequiresAccount) return;
  const secret = (await cookies()).get(guestCookieName(callId))?.value;
  if (secret && isRoomUuid(secret)) return hashGuestCallSecret(secret);
}
