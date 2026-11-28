import "server-only";
import { getPool } from "@/lib/db";

export async function getCoachClassCodes(coachId: string) {
  const { rows } = await getPool().query<{ class_code: string }>(
    "SELECT class_code FROM coach_class_codes WHERE coach_id = $1 ORDER BY class_code",
    [coachId],
  );
  return rows.map(({ class_code }) => class_code);
}

export async function registerCoachClassCode(coachId: string, classCode: string) {
  const { rowCount } = await getPool().query(
    "INSERT INTO coach_class_codes (coach_id, class_code) VALUES ($1, $2) ON CONFLICT DO NOTHING",
    [coachId, classCode],
  );
  return rowCount === 1;
}

export async function removeCoachClassCode(coachId: string, classCode: string) {
  const { rowCount } = await getPool().query(
    "DELETE FROM coach_class_codes WHERE coach_id = $1 AND class_code = $2",
    [coachId, classCode],
  );
  return rowCount === 1;
}
