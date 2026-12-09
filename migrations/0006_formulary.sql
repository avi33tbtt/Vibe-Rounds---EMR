-- S4.07a (E4.7): emr.formulary, the local drug (Nepal brand) to RxNorm mapping, reviewed by a named person.
-- PROTOTYPE. Synthetic data only. Not for clinical use.
-- Append only, like emr.resource: a review is a new version of the product row (same id, version + 1), never an update.
-- The current row of a product is the one with the highest version. A product starts as `proposed` with no code.
-- Many local products have no RxNorm match; they stay without a code (proposed or rejected).
CREATE TABLE emr.formulary (
  id           bigint      NOT NULL,
  version      integer     NOT NULL CHECK (version >= 1),
  product      text        NOT NULL CHECK (product = btrim(product) AND char_length(product) BETWEEN 1 AND 200 AND product !~ '[[:cntrl:]]'),
  state        text        NOT NULL CHECK (state IN ('proposed', 'approved', 'edited', 'rejected')),
  code         text,                                  -- RxNorm code (system is always RxNorm)
  display      text,                                  -- written by the server from the terminology
  terminology  text,                                  -- release version the code was checked against
  reviewer     text        CHECK (reviewer IS NULL OR (reviewer = btrim(reviewer) AND char_length(reviewer) BETWEEN 2 AND 100 AND reviewer !~ '[[:cntrl:]]')),
  reviewed_at  timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id, version),
  CHECK (state <> 'proposed' OR version = 1),                 -- a review never goes back to proposed
  CHECK (state <> 'proposed' OR (code IS NULL AND display IS NULL AND terminology IS NULL AND reviewer IS NULL AND reviewed_at IS NULL)),
  CHECK (state NOT IN ('approved', 'edited') OR (code IS NOT NULL AND display IS NOT NULL AND terminology IS NOT NULL AND reviewer IS NOT NULL AND reviewed_at IS NOT NULL)),
  CHECK (state <> 'rejected' OR (code IS NULL AND display IS NULL AND terminology IS NULL AND reviewer IS NOT NULL AND reviewed_at IS NOT NULL))
);
CREATE SEQUENCE emr.formulary_id_seq OWNED BY emr.formulary.id;
CREATE INDEX formulary_state_idx ON emr.formulary (state);
CREATE TRIGGER formulary_no_update_delete BEFORE UPDATE OR DELETE ON emr.formulary
  FOR EACH ROW EXECUTE FUNCTION emr.refuse_change();
CREATE TRIGGER formulary_no_truncate BEFORE TRUNCATE ON emr.formulary
  FOR EACH STATEMENT EXECUTE FUNCTION emr.refuse_change();
