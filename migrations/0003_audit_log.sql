-- S2.02c (E1.2): the audit log. One row for every allowed and every refused call that goes through the permission check.
-- Append only, with the same trigger function as emr.resource (S2.01). Holds ids and codes only, never clinical content.
-- PROTOTYPE. Synthetic data only. Not for clinical use.
CREATE TABLE emr.audit_log (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at            timestamptz NOT NULL DEFAULT now(),
  user_id       bigint,            -- null when nobody was signed in; no foreign key, so the log outlives any account change
  username      text,
  role          text,
  action        text        NOT NULL,   -- read, create, amend, mark_error, acknowledge, or an administration permission
  resource_type text,
  resource_id   text,
  patient_id    text,
  outcome       text        NOT NULL CHECK (outcome IN ('allowed', 'refused')),
  reason        text        CHECK (reason IS NULL OR reason IN ('not-signed-in', 'role-not-permitted'))
);
CREATE INDEX audit_log_at_idx      ON emr.audit_log (at);
CREATE INDEX audit_log_patient_idx ON emr.audit_log (patient_id, at);
CREATE INDEX audit_log_user_idx    ON emr.audit_log (user_id, at);

CREATE TRIGGER audit_log_no_update_delete BEFORE UPDATE OR DELETE ON emr.audit_log
  FOR EACH ROW EXECUTE FUNCTION emr.refuse_change();
CREATE TRIGGER audit_log_no_truncate BEFORE TRUNCATE ON emr.audit_log
  FOR EACH STATEMENT EXECUTE FUNCTION emr.refuse_change();
