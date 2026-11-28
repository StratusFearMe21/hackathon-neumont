CREATE TABLE IF NOT EXISTS coach_call_availability (
  coach_id uuid PRIMARY KEY REFERENCES neon_auth."user" (id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('live', 'busy', 'offline')),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS assignment_call_requests (
  id uuid PRIMARY KEY,
  attempt_id uuid NOT NULL,
  link_id text NOT NULL REFERENCES assignment_magic_links (id) ON DELETE CASCADE,
  caller_id uuid NOT NULL REFERENCES neon_auth."user" (id) ON DELETE CASCADE,
  coach_id uuid REFERENCES neon_auth."user" (id) ON DELETE CASCADE,
  state text NOT NULL DEFAULT 'ringing' CHECK (state IN ('ringing', 'accepted', 'cancelled')),
  caller_seen_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '45 seconds'),
  UNIQUE (caller_id, attempt_id)
);

CREATE INDEX IF NOT EXISTS assignment_calls_ringing_by_link
  ON assignment_call_requests (link_id, expires_at) WHERE state = 'ringing';

CREATE INDEX IF NOT EXISTS coach_class_codes_by_code ON coach_class_codes (class_code, coach_id);

CREATE TABLE IF NOT EXISTS assignment_call_declines (
  call_id uuid NOT NULL REFERENCES assignment_call_requests (id) ON DELETE CASCADE,
  coach_id uuid NOT NULL REFERENCES neon_auth."user" (id) ON DELETE CASCADE,
  PRIMARY KEY (call_id, coach_id)
);
