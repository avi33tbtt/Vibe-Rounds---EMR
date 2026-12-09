-- S4.07e1 (E4.7): emr.coding_review, decisions on the Needs coding queue (a coded element that has text and no code).
-- PROTOTYPE. Synthetic data only. Not for clinical use.
-- Append only, like emr.formulary: a decision is a new version of the same element (version + 1), never an update, so who proposed,
-- approved, edited or rejected a code, and when, stays in the table. The resource itself is not changed here (S4.07f applies a decision).
-- An element is (resource type, resource id, path, resource version): a new version of the resource starts with no decision, because
-- the words may have changed. The current decision of an element is the row with the highest version.
CREATE TABLE emr.coding_review (
  resource_type    text        NOT NULL CHECK (resource_type ~ '^[A-Za-z]{1,40}$'),
  resource_id      text        NOT NULL CHECK (char_length(resource_id) BETWEEN 1 AND 64 AND resource_id !~ '[[:cntrl:]]'),
  path             text        NOT NULL CHECK (path ~ '^[A-Za-z][A-Za-z0-9.\[\]]{0,199}$'),
  resource_version integer     NOT NULL CHECK (resource_version >= 1),
  version          integer     NOT NULL CHECK (version >= 1),
  state            text        NOT NULL CHECK (state IN ('proposed', 'approved', 'edited', 'rejected')),
  system           text,                                  -- code system URI (SNOMED CT, LOINC or RxNorm only; ICD can never be stored)
  code             text,
  display          text,                                  -- written by the server from the terminology
  terminology      text,                                  -- release version the code was checked against
  decided_by       text        NOT NULL CHECK (decided_by = btrim(decided_by) AND char_length(decided_by) BETWEEN 2 AND 100 AND decided_by !~ '[[:cntrl:]]'),
  decided_at       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (resource_type, resource_id, path, resource_version, version),
  CHECK (system IS NULL OR system IN ('http://snomed.info/sct', 'http://loinc.org', 'http://www.nlm.nih.gov/research/umls/rxnorm')),
  CHECK (state = 'rejected' OR (system IS NOT NULL AND code IS NOT NULL AND display IS NOT NULL AND terminology IS NOT NULL)),
  CHECK (state <> 'rejected' OR (system IS NULL AND code IS NULL AND display IS NULL AND terminology IS NULL))   -- a rejected element keeps no code
);
CREATE TRIGGER coding_review_no_update_delete BEFORE UPDATE OR DELETE ON emr.coding_review
  FOR EACH ROW EXECUTE FUNCTION emr.refuse_change();
CREATE TRIGGER coding_review_no_truncate BEFORE TRUNCATE ON emr.coding_review
  FOR EACH STATEMENT EXECUTE FUNCTION emr.refuse_change();
