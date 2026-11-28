export const MAX_ASSIGNMENT_NAME_LENGTH = 160;
export const MAX_SECTION_LENGTH = 64;
export const MAX_GUEST_NAME_LENGTH = 80;

export function readGuestName(input: unknown) {
  if (typeof input !== "string") return;
  const name = input.trim();
  if (name && name.length <= MAX_GUEST_NAME_LENGTH && !/\p{Cc}/u.test(name)) return name;
}

export function isMagicLinkId(value: string) {
  return value.length === 32 && !/[^A-Za-z0-9_-]/.test(value);
}

export function magicLinkPath(id: string) {
  return `/magic-links/${id}`;
}
