-- Coach and faculty roles. A user with no row is a student. Admins are not
-- stored here: they use the Neon Auth admin role on neon_auth."user".role.
CREATE TABLE IF NOT EXISTS user_roles (
  user_id uuid PRIMARY KEY REFERENCES neon_auth."user" (id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('coach', 'faculty')),
  assigned_by uuid REFERENCES neon_auth."user" (id) ON DELETE SET NULL,
  assigned_at timestamptz NOT NULL DEFAULT now()
);
