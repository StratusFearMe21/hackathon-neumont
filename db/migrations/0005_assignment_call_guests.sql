ALTER TABLE assignment_call_requests
  ALTER COLUMN caller_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS guest_key text,
  ADD COLUMN IF NOT EXISTS guest_name text;

ALTER TABLE assignment_call_requests
  DROP CONSTRAINT IF EXISTS assignment_calls_caller,
  ADD CONSTRAINT assignment_calls_caller CHECK (
    (caller_id IS NOT NULL AND guest_key IS NULL AND guest_name IS NULL)
    OR (caller_id IS NULL AND guest_key IS NOT NULL AND guest_name IS NOT NULL)
  );

CREATE UNIQUE INDEX IF NOT EXISTS assignment_calls_guest_key
  ON assignment_call_requests (guest_key) WHERE guest_key IS NOT NULL;
