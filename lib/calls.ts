const callIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const assignmentCallPrefix = "assignment-";

export function isRoomUuid(value: string) {
  return value.length === 36 && callIdPattern.test(value);
}

export function isCallId(value: string) {
  return isRoomUuid(value) || getAssignmentRequestId(value) !== undefined;
}

export function getAssignmentRequestId(value: string) {
  if (!value.startsWith(assignmentCallPrefix)) return;
  const id = value.slice(assignmentCallPrefix.length);
  if (isRoomUuid(id)) return id;
}

export function assignmentCallPath(id: string) {
  return `/calls/${assignmentCallPrefix}${id}`;
}
