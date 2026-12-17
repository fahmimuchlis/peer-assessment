-- Peer Assessment schema (Neon / Postgres)
CREATE TABLE IF NOT EXISTS courses (
  id            SERIAL PRIMARY KEY,
  name          TEXT NOT NULL,
  academic_year TEXT NOT NULL DEFAULT '',  -- e.g. 2026/2027 Ganjil
  course_code   TEXT NOT NULL DEFAULT ''   -- e.g. DKV123
);
-- Upgrade from the first version (course name was unique on its own)
ALTER TABLE courses ADD COLUMN IF NOT EXISTS academic_year TEXT NOT NULL DEFAULT '';
ALTER TABLE courses ADD COLUMN IF NOT EXISTS course_code TEXT NOT NULL DEFAULT '';
ALTER TABLE courses DROP CONSTRAINT IF EXISTS courses_name_key;
CREATE UNIQUE INDEX IF NOT EXISTS courses_name_year_key ON courses (name, academic_year);

CREATE TABLE IF NOT EXISTS students (
  id         SERIAL PRIMARY KEY,
  course_id  INT  NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  email      TEXT,            -- lowercase Gmail; NULL = cannot log in yet
  group_no   TEXT,            -- group label, used to pre-select members
  UNIQUE (course_id, name)
);
CREATE INDEX IF NOT EXISTS students_email_idx ON students (lower(email));

CREATE TABLE IF NOT EXISTS submissions (
  id              SERIAL PRIMARY KEY,
  course_id       INT  NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  evaluator_id    INT  NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  evaluator_email TEXT NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS submissions_eval_idx ON submissions (course_id, evaluator_id);

CREATE TABLE IF NOT EXISTS evaluations (
  id            SERIAL PRIMARY KEY,
  submission_id INT NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  evaluatee_id  INT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  scores        NUMERIC(3,1)[] NOT NULL,   -- Q1..Q19, each 1.0–4.0
  total         NUMERIC(5,2)  NOT NULL,    -- normalised 0–100
  comment       TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS evaluations_evaluatee_idx ON evaluations (evaluatee_id);

-- Settings (key/value). allow_resubmit: 'true' or 'false'
CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
INSERT INTO settings (key, value) VALUES ('allow_resubmit', 'false') ON CONFLICT DO NOTHING;

-- Lecturers added in the dashboard (main lecturers come from the ADMIN_EMAILS env var)
CREATE TABLE IF NOT EXISTS admins (
  email      TEXT PRIMARY KEY,
  added_by   TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
