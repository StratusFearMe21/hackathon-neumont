import "server-only";
import { randomUUID } from "node:crypto";
import type { AssignmentCall, IncomingAssignmentCall } from "@/lib/assignment-calls";
import type { CoachStatus } from "@/lib/dashboard/types";
import { getPool } from "@/lib/db";

const liveCoach = "a.status = 'live' AND a.last_seen_at > now() - interval '30 seconds'";
const ringingCall = `r.state = 'ringing' AND r.expires_at > now()
  AND r.caller_seen_at > now() - interval '20 seconds'`;
const eligibleCall = `${ringingCall} AND r.caller_id IS DISTINCT FROM $1
  AND NOT EXISTS (SELECT 1 FROM assignment_call_declines d WHERE d.call_id = r.id AND d.coach_id = $1)`;

type AssignmentCaller = { userId?: never; guestKey: string } | { userId: string; guestKey?: never };
type StartingCaller = { userId: string; attemptId: string } | { guestKey: string; name: string };

export async function startAssignmentCall(caller: StartingCaller, linkId: string) {
  const db = getPool();
  const id = randomUUID();
  const userId = "userId" in caller ? caller.userId : null;
  const attemptId = "attemptId" in caller ? caller.attemptId : id;
  const guestKey = "guestKey" in caller ? caller.guestKey : null;
  const guestName = "name" in caller ? caller.name : null;
  const inserted = await db.query<AssignmentCall>(
    `INSERT INTO assignment_call_requests (caller_id, link_id, attempt_id, id, guest_key, guest_name)
     SELECT $1, l.id, $3, $4, $5, $6 FROM assignment_magic_links l
     WHERE l.id = $2 AND EXISTS (
       SELECT 1 FROM coach_class_codes c
       JOIN coach_call_availability a ON a.coach_id = c.coach_id
       JOIN user_roles role ON role.user_id = c.coach_id AND role.role = 'coach'
       JOIN neon_auth."user" u ON u.id = c.coach_id
       WHERE c.class_code = l.class_code AND c.coach_id IS DISTINCT FROM $1 AND ${liveCoach}
         AND NOT coalesce('admin' = ANY (string_to_array(u.role, ',')), false)
     )
     ON CONFLICT DO NOTHING
     RETURNING id, state`,
    [userId, linkId, attemptId, id, guestKey, guestName],
  );
  if (inserted.rows[0]) return inserted.rows[0];

  const { rows } = await db.query<{ id: string }>(
    `SELECT id FROM assignment_call_requests WHERE link_id = $2
     AND ((caller_id = $1 AND attempt_id = $3) OR guest_key = $4)`,
    [userId, linkId, attemptId, guestKey],
  );
  return rows[0] ? pollAssignmentCall(caller, rows[0].id) : null;
}

export async function pollAssignmentCall(caller: AssignmentCaller, id: string, cancel = false) {
  const db = getPool();
  const values = [id, caller.userId ?? null, caller.guestKey ?? null];
  const { rows } = await db.query<AssignmentCall>(
    `UPDATE assignment_call_requests r
     SET ${cancel ? "state = 'cancelled'" : "caller_seen_at = now()"}
     WHERE r.id = $1 AND (r.caller_id = $2 OR r.guest_key = $3) AND ${ringingCall}
     RETURNING id, state`,
    values,
  );
  if (rows[0]) return rows[0];

  const result = await db.query<AssignmentCall>(
    `SELECT id, CASE WHEN state = 'ringing' THEN 'expired' ELSE state END AS state
     FROM assignment_call_requests WHERE id = $1 AND (caller_id = $2 OR guest_key = $3)`,
    values,
  );
  return result.rows[0] ?? null;
}

export async function setCoachCallStatus(coachId: string, status: CoachStatus) {
  await getPool().query(
    `INSERT INTO coach_call_availability (coach_id, status) VALUES ($1, $2)
     ON CONFLICT (coach_id) DO UPDATE SET status = excluded.status, last_seen_at = now()`,
    [coachId, status],
  );
}

export async function getCoachCallUpdate(coachId: string) {
  const db = getPool();
  const updated = await db.query(
    "UPDATE coach_call_availability SET last_seen_at = now() WHERE coach_id = $1 AND status = 'live'",
    [coachId],
  );
  if (!updated.rowCount) {
    const { rows } = await db.query<{ status: CoachStatus }>(
      "SELECT status FROM coach_call_availability WHERE coach_id = $1",
      [coachId],
    );
    return { status: rows[0]?.status ?? "offline", incoming: null };
  }

  const { rows } = await db.query<IncomingAssignmentCall>(
    `SELECT r.id, COALESCE(r.guest_name, u.name) AS "callerName", l.class_code AS "classCode",
            l.assignment_name AS "assignmentName", l.section
     FROM coach_class_codes c
     JOIN assignment_magic_links l ON l.class_code = c.class_code
     JOIN assignment_call_requests r ON r.link_id = l.id
     LEFT JOIN neon_auth."user" u ON u.id = r.caller_id
     WHERE c.coach_id = $1 AND ${eligibleCall}
     ORDER BY r.expires_at, r.id LIMIT 1`,
    [coachId],
  );
  return { status: "live" as const, incoming: rows[0] ?? null };
}

export async function acceptAssignmentCall(coachId: string, id: string) {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    // Lock this coach's availability before attempting to claim the request.
    const available = await client.query(
      `UPDATE coach_call_availability a SET status = 'busy' WHERE a.coach_id = $1 AND ${liveCoach}`,
      [coachId],
    );
    const accepted = available.rowCount && (await client.query(
      `UPDATE assignment_call_requests r SET coach_id = $1, state = 'accepted'
       FROM assignment_magic_links l JOIN coach_class_codes c ON c.class_code = l.class_code
       WHERE r.id = $2 AND r.link_id = l.id AND c.coach_id = $1 AND ${eligibleCall}`,
      [coachId, id],
    )).rowCount;
    await client.query(accepted ? "COMMIT" : "ROLLBACK");
    return Boolean(accepted);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function declineAssignmentCall(coachId: string, id: string) {
  await getPool().query(
    `INSERT INTO assignment_call_declines (coach_id, call_id)
     SELECT $1, r.id FROM assignment_call_requests r
     JOIN assignment_magic_links l ON l.id = r.link_id
     JOIN coach_class_codes c ON c.class_code = l.class_code AND c.coach_id = $1
     WHERE r.id = $2 AND ${eligibleCall}
     ON CONFLICT DO NOTHING`,
    [coachId, id],
  );
}

export async function canJoinAssignmentCall(id: string, userId: string) {
  const { rowCount } = await getPool().query(
    `SELECT 1 FROM assignment_call_requests
     WHERE id = $1 AND state = 'accepted' AND (caller_id = $2 OR coach_id = $2)`,
    [id, userId],
  );
  return rowCount === 1;
}

export async function getGuestAssignmentParticipant(id: string, guestKey: string) {
  const { rows } = await getPool().query<{ name: string }>(
    `SELECT guest_name AS name FROM assignment_call_requests
     WHERE id = $1 AND guest_key = $2 AND state = 'accepted'`,
    [id, guestKey],
  );
  return rows[0] ? { id: `guest-${id}`, name: rows[0].name } : null;
}
