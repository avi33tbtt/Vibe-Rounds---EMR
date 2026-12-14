-- S19.09d (W43): SMART authorization code with PKCE. See docs/SMART_DESIGN.md. PROTOTYPE. Synthetic data only. Not for clinical use.
-- A code lives 60 seconds, is used once, and only its SHA-256 is stored. It is bound to the client, the redirect URI, the PKCE challenge, the person and the patient.
CREATE TABLE emr.smart_code (
  code_hash      text        PRIMARY KEY CHECK (code_hash ~ '^[0-9a-f]{64}$'),
  client_id      text        NOT NULL,
  user_id        bigint      NOT NULL REFERENCES emr.users (id),
  redirect_uri   text        NOT NULL,
  scope          text        NOT NULL,
  patient_id     text,
  code_challenge text        NOT NULL CHECK (code_challenge ~ '^[A-Za-z0-9_-]{43}$'),
  created_at     timestamptz NOT NULL DEFAULT now(),
  expires_at     timestamptz NOT NULL,
  used_at        timestamptz,
  CHECK (expires_at > created_at)
);
CREATE INDEX smart_code_expires_idx ON emr.smart_code (expires_at);

-- An app token belongs to a person, may be bound to one patient, and remembers its code: a second use of the code takes back every token it made.
ALTER TABLE emr.smart_token ADD COLUMN user_id bigint REFERENCES emr.users (id);
ALTER TABLE emr.smart_token ADD COLUMN patient_id text;
ALTER TABLE emr.smart_token ADD COLUMN code_hash text;
CREATE INDEX smart_token_code_idx ON emr.smart_token (code_hash);

ALTER TABLE emr.audit_log DROP CONSTRAINT audit_log_reason_check;
ALTER TABLE emr.audit_log ADD CONSTRAINT audit_log_reason_check
  CHECK (reason IS NULL OR reason IN ('not-signed-in', 'role-not-permitted', 'bad-login', 'throttled',
                                      'bad-client', 'bad-scope', 'bad-request', 'bad-token', 'scope-not-granted',
                                      'denied-by-user', 'bad-code', 'bad-origin'));
