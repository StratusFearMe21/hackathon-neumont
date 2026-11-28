const callIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export function isCallId(value: string) {
  return value.length === 36 && callIdPattern.test(value);
}
