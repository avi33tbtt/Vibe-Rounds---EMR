-- S2.01 (E1.1): schema emr, the resource store table and its append-only rule.
-- PROTOTYPE. Synthetic data only. Not for clinical use.
-- Other tables of PLAN 4.1 arrive with the rows that use them: users, sessions, audit_log (S2.02),
-- outbox (S3.02), patient_identity (S3.03), form_capture (S5.07).
CREATE SCHEMA IF NOT EXISTS emr;

-- One row per version of a FHIR resource. A change is a new row; a mistake is a new version with status entered-in-error.
-- `status` is the record status (not the FHIR resource's own status field).
CREATE TABLE emr.resource (
  type        text        NOT NULL,
  id          text        NOT NULL,
  version     integer     NOT NULL CHECK (version >= 1),
  patient_id  text,
  status      text        NOT NULL CHECK (status IN ('active', 'entered-in-error')),
  json        jsonb       NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  recorded_by text        NOT NULL CHECK (recorded_by <> ''),
  PRIMARY KEY (type, id, version),
  CONSTRAINT resource_json_type CHECK (json->>'resourceType' = type),
  CONSTRAINT resource_json_id   CHECK (json->>'id' = id),
  -- every record belongs to a patient, except the two types that are not about one; a Patient's patient_id is its own id
  CONSTRAINT resource_patient   CHECK (
    (type IN ('Practitioner', 'Organization') AND patient_id IS NULL)
    OR (type = 'Patient' AND patient_id = id)
    OR (type NOT IN ('Patient', 'Practitioner', 'Organization') AND patient_id IS NOT NULL))
);
CREATE INDEX resource_patient_idx ON emr.resource (patient_id, type);

-- Latest version of each resource, for reading and searching. Kept by the trigger below, never written by hand.
CREATE TABLE emr.current (
  type        text        NOT NULL,
  id          text        NOT NULL,
  version     integer     NOT NULL,
  patient_id  text,
  status      text        NOT NULL,
  recorded_at timestamptz NOT NULL,
  recorded_by text        NOT NULL,
  PRIMARY KEY (type, id),
  FOREIGN KEY (type, id, version) REFERENCES emr.resource (type, id, version)
);
CREATE INDEX current_patient_idx ON emr.current (patient_id, type);

-- Versions count 1, 2, 3 with no gap and no repeat. The advisory lock makes two writers of one resource take turns.
CREATE FUNCTION emr.resource_check_version() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE last integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.type || '/' || NEW.id, 0));
  SELECT max(version) INTO last FROM emr.resource WHERE type = NEW.type AND id = NEW.id;
  IF NEW.version <> COALESCE(last, 0) + 1 THEN
    RAISE EXCEPTION 'emr.resource % % version must be %, got %', NEW.type, NEW.id, COALESCE(last, 0) + 1, NEW.version
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER resource_version BEFORE INSERT ON emr.resource
  FOR EACH ROW EXECUTE FUNCTION emr.resource_check_version();

CREATE FUNCTION emr.resource_update_current() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO emr.current (type, id, version, patient_id, status, recorded_at, recorded_by)
  VALUES (NEW.type, NEW.id, NEW.version, NEW.patient_id, NEW.status, NEW.recorded_at, NEW.recorded_by)
  ON CONFLICT (type, id) DO UPDATE SET version = EXCLUDED.version, patient_id = EXCLUDED.patient_id,
    status = EXCLUDED.status, recorded_at = EXCLUDED.recorded_at, recorded_by = EXCLUDED.recorded_by;
  RETURN NULL;
END $$;
CREATE TRIGGER resource_current AFTER INSERT ON emr.resource
  FOR EACH ROW EXECUTE FUNCTION emr.resource_update_current();

-- Append only: no UPDATE, no DELETE, no TRUNCATE. (The table owner can still drop or disable a trigger;
-- roles and grants come with S2.02, and the security review is S8.14.)
CREATE FUNCTION emr.refuse_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% on % is refused: the table is append only', TG_OP, TG_TABLE_NAME
    USING ERRCODE = 'restrict_violation';
END $$;
CREATE TRIGGER resource_no_update_delete BEFORE UPDATE OR DELETE ON emr.resource
  FOR EACH ROW EXECUTE FUNCTION emr.refuse_change();
CREATE TRIGGER resource_no_truncate BEFORE TRUNCATE ON emr.resource
  FOR EACH STATEMENT EXECUTE FUNCTION emr.refuse_change();
