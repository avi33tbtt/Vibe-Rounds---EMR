-- S5.07c (E5.2): emr.form_capture, which VCF form (id and version) a stored QuestionnaireResponse came from.
-- PROTOTYPE. Synthetic data only. Not for clinical use.
-- Append only. One row for one stored version of a response. checksum is the sha256 of that stored response (src/store/form-capture.js).
CREATE TABLE emr.form_capture (
  response_type    text        NOT NULL DEFAULT 'QuestionnaireResponse' CHECK (response_type = 'QuestionnaireResponse'),
  response_id      text        NOT NULL,
  response_version integer     NOT NULL,
  patient_id       text        NOT NULL,
  form_id          text        NOT NULL CHECK (form_id ~ '^[A-Za-z0-9._-]{1,64}$'),
  form_version     integer     NOT NULL CHECK (form_version >= 1),
  checksum         text        NOT NULL CHECK (checksum ~ '^[0-9a-f]{64}$'),
  saved_by         text        NOT NULL CHECK (saved_by <> ''),
  saved_at         timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (response_id, response_version),
  FOREIGN KEY (response_type, response_id, response_version) REFERENCES emr.resource (type, id, version)
);
CREATE INDEX form_capture_patient_idx ON emr.form_capture (patient_id, saved_at);
CREATE TRIGGER form_capture_no_update_delete BEFORE UPDATE OR DELETE ON emr.form_capture
  FOR EACH ROW EXECUTE FUNCTION emr.refuse_change();
CREATE TRIGGER form_capture_no_truncate BEFORE TRUNCATE ON emr.form_capture
  FOR EACH STATEMENT EXECUTE FUNCTION emr.refuse_change();
