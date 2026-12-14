-- S19.09c (W43): SMART on FHIR backend tokens. See docs/SMART_DESIGN.md. PROTOTYPE. Synthetic data only. Not for clinical use.
-- Only the SHA-256 of an access token is stored (the pattern of emr.sessions), so a copy of this table cannot be used to call the API.
CREATE TABLE emr.smart_token (
  token_hash text        PRIMARY KEY CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  client_id  text        NOT NULL,
  scope      text        NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  CHECK (expires_at > created_at)
);
CREATE INDEX smart_token_expires_idx ON emr.smart_token (expires_at);

-- Every client assertion id (jti) that was accepted, kept until the assertion would have expired: a second use is a replay.
CREATE TABLE emr.smart_jti (
  client_id  text        NOT NULL,
  jti        text        NOT NULL CHECK (length(jti) BETWEEN 1 AND 200),
  expires_at timestamptz NOT NULL,
  PRIMARY KEY (client_id, jti)
);
CREATE INDEX smart_jti_expires_idx ON emr.smart_jti (expires_at);

-- The audit log also records token requests (issued or refused), a bearer token that was not accepted, and a read refused by scope.
ALTER TABLE emr.audit_log DROP CONSTRAINT audit_log_reason_check;
ALTER TABLE emr.audit_log ADD CONSTRAINT audit_log_reason_check
  CHECK (reason IS NULL OR reason IN ('not-signed-in', 'role-not-permitted', 'bad-login', 'throttled',
                                      'bad-client', 'bad-scope', 'bad-request', 'bad-token', 'scope-not-granted'));
