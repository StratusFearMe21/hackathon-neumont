import { grantableRole, listManagedUsers } from "@/lib/dashboard/roles";
import { roleLabels } from "@/lib/dashboard/role-labels";
import { RoleButton } from "./role-button";
import styles from "./dashboard.module.css";

// Lists the users the actor can manage, with a button to grant or remove the
// one role the actor hands out.
export async function ManageRoles({ actor }: { actor: keyof typeof grantableRole }) {
  const role = grantableRole[actor];
  const label = roleLabels[role].toLowerCase();
  const users = await listManagedUsers(actor);

  if (users.length === 0) {
    return <p className={styles.subtle}>No users to manage yet.</p>;
  }

  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col">Email</th>
            <th scope="col">Role</th>
            <th scope="col">
              <span className={styles.visuallyHidden}>Change role</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {users.map((user) => (
            <tr key={user.id}>
              <th scope="row">{user.name || "—"}</th>
              <td>{user.email}</td>
              <td>{roleLabels[user.role]}</td>
              <td>
                {user.role === role ? (
                  <RoleButton userId={user.id} grant={false} label={`Remove ${label}`} />
                ) : (
                  <RoleButton userId={user.id} grant label={`Make ${label}`} />
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
