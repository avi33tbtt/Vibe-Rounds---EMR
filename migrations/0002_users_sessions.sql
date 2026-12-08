-- S2.02b (E1.2): EMR accounts and sessions. Separate from the analytics apps' public.users (PLAN section 4.1).
-- PROTOTYPE. Synthetic data only. Not for clinical use.
CREATE TABLE emr.users (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  username      text        NOT NULL CHECK (username = lower(username) AND username ~ '^[a-z0-9._-]{3,64}$'),
  role          text        NOT NULL CHECK (role IN ('admin', 'doctor', 'nurse', 'lab', 'viewer')),
  password_hash text        NOT NULL CHECK (password_hash LIKE 'scrypt$%'),
  active        boolean     NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (username)
);

-- Only a SHA-256 of the session token is stored, so a copy of this table cannot be used to sign in.
CREATE TABLE emr.sessions (
  token_hash text        PRIMARY KEY CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  user_id    bigint      NOT NULL REFERENCES emr.users (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  CHECK (expires_at > created_at)
);
CREATE INDEX sessions_user_idx ON emr.sessions (user_id);
