CREATE TABLE IF NOT EXISTS coach_class_codes (
  coach_id uuid NOT NULL REFERENCES neon_auth."user" (id) ON DELETE CASCADE,
  class_code text NOT NULL CHECK (char_length(class_code) BETWEEN 1 AND 64),
  PRIMARY KEY (coach_id, class_code)
);
