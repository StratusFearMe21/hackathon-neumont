export type AssignmentCall = { id: string; state: "ringing" | "accepted" | "cancelled" | "expired" };

export type IncomingAssignmentCall = {
  id: string;
  callerName: string;
  classCode: string;
  assignmentName: string;
  section: string;
};

export async function sendCallCommand<T>(
  path: "/api/assignment-calls" | "/api/coach-calls",
  body: Record<string, string>,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Could not reach the call service.");
  return data;
}
