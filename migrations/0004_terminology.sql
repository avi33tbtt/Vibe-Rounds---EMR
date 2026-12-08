-- S2.06d (E2.2): a loaded terminology release, one table keyed by system, code and release version.
-- PROTOTYPE. Synthetic data only. Not for clinical use. Holds only SNOMED CT, LOINC and RxNorm (E-06: no ICD).
-- Unlike emr.resource this is reference data: a release can be loaded again (replaced) or removed; no append-only trigger.
CREATE SCHEMA IF NOT EXISTS terminology;

CREATE TABLE terminology.concept (
  system       text        NOT NULL,
  code         text        NOT NULL,
  release      text        NOT NULL,
  display      text        NOT NULL,
  display_norm text        NOT NULL,
  terms        text[]      NOT NULL,          -- normalised display and synonyms, as src/terminology/index.js builds them
  version      text        NOT NULL,
  status       text        NOT NULL CHECK (status IN ('verified', 'unverified')),
  loaded_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (system, code, release),
  CHECK (system IN ('http://snomed.info/sct', 'http://loinc.org', 'http://www.nlm.nih.gov/research/umls/rxnorm')),
  CHECK (code <> '' AND display <> '')
);
CREATE INDEX concept_release_idx ON terminology.concept (system, release, loaded_at);
