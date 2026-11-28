import "server-only";
import { randomBytes } from "node:crypto";
import { getPool } from "@/lib/db";

type AssignmentDetails = { classCode: string; assignmentName: string; section: string };

export async function saveAssignmentLink(userId: string, details: AssignmentDetails) {
  const id = randomBytes(24).toString("base64url");
  await getPool().query(
    `INSERT INTO assignment_magic_links (id, created_by, class_code, assignment_name, section)
     VALUES ($1, $2, $3, $4, $5)`,
    [id, userId, details.classCode, details.assignmentName, details.section],
  );
  return id;
}

export async function getAssignmentLink(id: string): Promise<AssignmentDetails | undefined> {
  const { rows } = await getPool().query<AssignmentDetails>(
    `SELECT class_code AS "classCode", assignment_name AS "assignmentName", section
     FROM assignment_magic_links WHERE id = $1`,
    [id],
  );
  return rows[0];
}
