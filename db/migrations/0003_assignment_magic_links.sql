CREATE TABLE IF NOT EXISTS assignment_magic_links (
  id text PRIMARY KEY CHECK (id ~ '^[A-Za-z0-9_-]{32}$'),
  created_by uuid NOT NULL REFERENCES neon_auth."user" (id) ON DELETE CASCADE,
  class_code text NOT NULL CHECK (char_length(class_code) BETWEEN 1 AND 64),
  assignment_name text NOT NULL CHECK (char_length(assignment_name) BETWEEN 1 AND 160),
  section text NOT NULL CHECK (char_length(section) BETWEEN 1 AND 64)
);
