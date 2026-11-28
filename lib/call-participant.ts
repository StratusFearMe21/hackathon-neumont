import "server-only";
import { canJoinAssignmentCall, getGuestAssignmentParticipant } from "@/lib/assignment-call-store";
import { getGuestCallKey } from "@/lib/assignment-guest";
import { auth } from "@/lib/auth/server";
import { getAssignmentRequestId } from "@/lib/calls";

type CallAccess =
  | { status: "allowed"; participant: { id: string; name: string }; guest: boolean }
  | { status: "signed-out" | "forbidden" | "unavailable" };

export async function getCallParticipant(roomId: string, fresh = false): Promise<CallAccess> {
  const assignmentId = getAssignmentRequestId(roomId);
  try {
    if (assignmentId) {
      const guestKey = await getGuestCallKey(assignmentId);
      if (guestKey) {
        const participant = await getGuestAssignmentParticipant(assignmentId, guestKey);
        if (participant) return { status: "allowed", participant, guest: true };
      }
    }

    const { data: session, error } = await auth.getSession(fresh
      ? { query: { disableCookieCache: "true" } }
      : undefined);
    if (error) return { status: "unavailable" };
    if (!session?.user) return { status: "signed-out" };

    const { id, name } = session.user;
    if (assignmentId && !await canJoinAssignmentCall(assignmentId, id)) {
      return { status: "forbidden" };
    }
    return { status: "allowed", participant: { id, name }, guest: false };
  } catch (error) {
    console.error("Could not verify call access", error);
    return { status: "unavailable" };
  }
}
