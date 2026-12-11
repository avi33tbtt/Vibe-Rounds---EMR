-- S8.12c2 (E7.1): staging for a FHIR Bundle that someone wants to import. PROTOTYPE. Synthetic data only. Not for clinical use.
-- A staged item is NOT a record: nothing here is in emr.resource, emr.current, the outbox or the feed. A doctor accepts or rejects each item later (S8.12d).
-- emr.import_batch is append only. emr.import_item may change only its state columns (staged -> accepted or rejected, once); its resource never changes; no delete.
CREATE TABLE emr.import_batch (
  id          bigserial   PRIMARY KEY,
  source_patient_id text  NOT NULL CHECK (source_patient_id ~ '^[A-Za-z0-9.-]{1,64}$'),   -- the Patient id inside the file, not an EMR patient
  entry_count integer     NOT NULL CHECK (entry_count >= 1),
  checksum    text        NOT NULL CHECK (checksum ~ '^[0-9a-f]{64}$'),                    -- sha256 of the staged Bundle as received
  staged_by   text        NOT NULL CHECK (staged_by <> ''),
  staged_at   timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE emr.import_item (
  batch_id      bigint  NOT NULL REFERENCES emr.import_batch (id),
  entry         integer NOT NULL CHECK (entry >= 0),
  resource_type text    NOT NULL CHECK (resource_type <> ''),
  resource_id   text    NOT NULL CHECK (resource_id ~ '^[A-Za-z0-9.-]{1,64}$'),
  resource      jsonb   NOT NULL,
  state         text    NOT NULL DEFAULT 'staged' CHECK (state IN ('staged', 'accepted', 'rejected')),
  decided_by    text    CHECK (decided_by IS NULL OR decided_by <> ''),
  decided_at    timestamptz,
  PRIMARY KEY (batch_id, entry),
  UNIQUE (batch_id, resource_type, resource_id),
  CHECK ((state = 'staged') = (decided_by IS NULL AND decided_at IS NULL))
);
CREATE INDEX import_item_state_idx ON emr.import_item (batch_id, state);
CREATE FUNCTION emr.import_item_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'DELETE on import_item is refused: staged items are never deleted' USING ERRCODE = 'restrict_violation';
  END IF;
  IF OLD.state <> 'staged' THEN
    RAISE EXCEPTION 'import_item % of batch % was already decided', OLD.entry, OLD.batch_id USING ERRCODE = 'restrict_violation';
  END IF;
  IF (NEW.batch_id, NEW.entry, NEW.resource_type, NEW.resource_id, NEW.resource) IS DISTINCT FROM (OLD.batch_id, OLD.entry, OLD.resource_type, OLD.resource_id, OLD.resource) THEN
    RAISE EXCEPTION 'a staged resource is never changed' USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER import_item_guard BEFORE UPDATE OR DELETE ON emr.import_item
  FOR EACH ROW EXECUTE FUNCTION emr.import_item_guard();
CREATE TRIGGER import_item_no_truncate BEFORE TRUNCATE ON emr.import_item
  FOR EACH STATEMENT EXECUTE FUNCTION emr.refuse_change();
CREATE TRIGGER import_batch_no_update_delete BEFORE UPDATE OR DELETE ON emr.import_batch
  FOR EACH ROW EXECUTE FUNCTION emr.refuse_change();
CREATE TRIGGER import_batch_no_truncate BEFORE TRUNCATE ON emr.import_batch
  FOR EACH STATEMENT EXECUTE FUNCTION emr.refuse_change();
