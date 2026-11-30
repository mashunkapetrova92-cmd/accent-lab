-- Fluentwren accounts database (Cloudflare D1).
-- Times are milliseconds since 1970 (UTC).

CREATE TABLE IF NOT EXISTS codes (
  code TEXT PRIMARY KEY,               -- the access code students type, e.g. SCHOOL-7K4P
  school TEXT NOT NULL,                -- the school's name, shown in the admin page
  domain TEXT,                         -- optional: only e-mails ending with @domain may use the code
  paid_until INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  reminded_for INTEGER NOT NULL DEFAULT 0, -- paid_until value the owner was last reminded about
  created INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  pw TEXT NOT NULL,                    -- salt$hash (the browser stretches the password first)
  code TEXT NOT NULL,
  created INTEGER NOT NULL,
  trial_until INTEGER NOT NULL,
  blocked INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS users_code ON users(code);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,                 -- short public id, shown in the devices list
  token_hash TEXT NOT NULL UNIQUE,     -- SHA-256 of the secret token kept on the device
  user_id INTEGER NOT NULL,
  device TEXT,
  created INTEGER NOT NULL,
  last_seen INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS attempts (
  key TEXT PRIMARY KEY,                -- what is being limited, e.g. login:mail@example.com
  n INTEGER NOT NULL,
  since INTEGER NOT NULL
);
