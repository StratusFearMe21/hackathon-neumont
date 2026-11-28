export const MAX_CLASS_CODE_LENGTH = 64;

export function normalizeClassCode(input: unknown) {
  if (typeof input !== "string") return;
  const code = input.trim().toUpperCase();
  if (code && code.length <= MAX_CLASS_CODE_LENGTH && !/\p{Cc}/u.test(code)) return code;
}
