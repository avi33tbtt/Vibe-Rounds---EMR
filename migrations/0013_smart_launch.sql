-- S19.09e (W43): SMART EHR launch. See docs/SMART_DESIGN.md. PROTOTYPE. Synthetic data only. Not for clinical use.
-- A launch id is made when a person presses "Open app" in a chart. It lives 5 minutes, is used once, and only its SHA-256 is stored.
-- It is bound to the app, the person and the patient, so the app can never be handed a patient the person did not open.
CREATE TABLE emr.smart_launch (
  launch_hash text        PRIMARY KEY CHECK (launch_hash ~ '^[0-9a-f]{64}$'),
  client_id   text        NOT NULL,
  user_id     bigint      NOT NULL REFERENCES emr.users (id),
  patient_id  text        NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz NOT NULL,
  used_at     timestamptz,
  CHECK (expires_at > created_at)
);
CREATE INDEX smart_launch_expires_idx ON emr.smart_launch (expires_at);

ALTER TABLE emr.audit_log DROP CONSTRAINT audit_log_reason_check;
ALTER TABLE emr.audit_log ADD CONSTRAINT audit_log_reason_check
  CHECK (reason IS NULL OR reason IN ('not-signed-in', 'role-not-permitted', 'bad-login', 'throttled',
                                      'bad-client', 'bad-scope', 'bad-request', 'bad-token', 'scope-not-granted',
                                      'denied-by-user', 'bad-code', 'bad-origin', 'bad-launch'));
