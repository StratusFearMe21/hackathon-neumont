import "server-only";
import { getPool } from "@/lib/db";
import type { Role } from "./types";

export type RoleUser = { id: string; name: string; email: string; role: Role };

// The role each role hands out. Taking it away makes the user a student again.
export const grantableRole = { admin: "faculty", faculty: "coach" } as const satisfies Partial<
  Record<Role, Role>
>;

export function grantsRoles(role: Role): role is keyof typeof grantableRole {
  return role in grantableRole;
}

// Admins manage everyone except other admins; faculty manage students and coaches.
export function canManage(actor: Role, target: Role) {
  if (actor === "admin") return target !== "admin";
  if (actor === "faculty") return target === "student" || target === "coach";
  return false;
}

// Admins come from the Neon Auth admin role, which Better Auth may store as a
// comma-separated list. Coach and faculty come from user_roles.
const userRoleSql = `
  SELECT u.id, u.name, u.email,
    CASE
      WHEN 'admin' = ANY (string_to_array(u.role, ',')) THEN 'admin'
      ELSE coalesce(r.role, 'student')
    END AS role
  FROM neon_auth."user" u
  LEFT JOIN user_roles r ON r.user_id = u.id`;

export async function getUserRole(userId: string): Promise<Role> {
  const { rows } = await getPool().query<RoleUser>(`${userRoleSql} WHERE u.id = $1`, [userId]);
  return rows[0]?.role ?? "student";
}

export async function listManagedUsers(actor: Role) {
  const { rows } = await getPool().query<RoleUser>(`${userRoleSql} ORDER BY u.name, u.email`);
  return rows.filter((user) => canManage(actor, user.role));
}

// Grants or removes the actor's grantable role on the target. Returns an error
// message when the actor is not allowed to make the change.
export async function changeRole(
  actor: { id: string; role: Role },
  targetId: string,
  grant: boolean,
) {
  if (!grantsRoles(actor.role)) {
    return "You can't change roles.";
  }
  const role = grantableRole[actor.role];
  const target = await getUserRole(targetId);
  if (targetId === actor.id || !canManage(actor.role, target)) {
    return "You can't change this user's role.";
  }

  if (grant) {
    await getPool().query(
      `INSERT INTO user_roles (user_id, role, assigned_by) VALUES ($1, $2, $3)
       ON CONFLICT (user_id) DO UPDATE
         SET role = excluded.role, assigned_by = excluded.assigned_by, assigned_at = now()`,
      [targetId, role, actor.id],
    );
  } else {
    await getPool().query("DELETE FROM user_roles WHERE user_id = $1 AND role = $2", [targetId, role]);
  }
  return null;
}
