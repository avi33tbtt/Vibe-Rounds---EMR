-- S8.15g1 (security finding 3): the audit log also records sign-ins, failed sign-ins, throttled attempts and sign-outs.
-- Only the allowed `reason` values change; rows already written stay as they are. Holds the user name typed (never the password).
-- PROTOTYPE. Synthetic data only. Not for clinical use.
ALTER TABLE emr.audit_log DROP CONSTRAINT audit_log_reason_check;
ALTER TABLE emr.audit_log ADD CONSTRAINT audit_log_reason_check
  CHECK (reason IS NULL OR reason IN ('not-signed-in', 'role-not-permitted', 'bad-login', 'throttled'));
