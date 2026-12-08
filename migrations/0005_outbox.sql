-- S3.02a (E3.1): emr.outbox, the list of resource versions waiting to be written to the analytics feed.
-- PROTOTYPE. Synthetic data only. Not for clinical use.
-- A row is added by a trigger in the same transaction as the emr.resource insert, so a version and its outbox row
-- are stored together or not at all. Only the types the feed has a table for are queued (vendor/case-schema.js:
-- Patient, Encounter, Observation, Condition, Procedure, Immunization, MedicationStatement, AllergyIntolerance, Organization).
-- A new version of a resource, including entered-in-error, is a new outbox row; the projector (S3.02c) reads the latest.
CREATE TABLE emr.outbox (
  seq          bigserial   PRIMARY KEY,
  type         text        NOT NULL,
  id           text        NOT NULL,
  version      integer     NOT NULL,
  enqueued_at  timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  attempts     integer     NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_error   text,
  UNIQUE (type, id, version),
  FOREIGN KEY (type, id, version) REFERENCES emr.resource (type, id, version)
);
CREATE INDEX outbox_pending_idx ON emr.outbox (seq) WHERE processed_at IS NULL;

CREATE FUNCTION emr.resource_enqueue() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO emr.outbox (type, id, version) VALUES (NEW.type, NEW.id, NEW.version);
  RETURN NULL;
END $$;
CREATE TRIGGER resource_outbox AFTER INSERT ON emr.resource
  FOR EACH ROW WHEN (NEW.type IN ('Patient', 'Encounter', 'Observation', 'Condition', 'Procedure', 'Immunization',
                                  'MedicationStatement', 'AllergyIntolerance', 'Organization'))
  EXECUTE FUNCTION emr.resource_enqueue();

-- The projector may only mark progress (processed_at, attempts, last_error); which version a row names never changes,
-- and a row that is still waiting is never deleted. A processed row may be cleaned up.
CREATE FUNCTION emr.outbox_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.processed_at IS NULL THEN
      RAISE EXCEPTION 'DELETE on emr.outbox is refused: row % has not been processed', OLD.seq USING ERRCODE = 'restrict_violation';
    END IF;
    RETURN OLD;
  END IF;
  IF NEW.seq <> OLD.seq OR NEW.type <> OLD.type OR NEW.id <> OLD.id OR NEW.version <> OLD.version OR NEW.enqueued_at <> OLD.enqueued_at THEN
    RAISE EXCEPTION 'UPDATE on emr.outbox is refused: only processed_at, attempts and last_error may change' USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER outbox_guard BEFORE UPDATE OR DELETE ON emr.outbox
  FOR EACH ROW EXECUTE FUNCTION emr.outbox_guard();
