-- Version 007 is reserved for the optional Google Docs integration.
-- No catalog is activated by this migration; the legacy Zoom profile remains in use.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM schema_migrations WHERE version > 8) THEN
    RAISE EXCEPTION 'Future migration found; native application migration aborted';
  END IF;
  IF EXISTS (
    SELECT 1 FROM schema_migrations WHERE version = 7 AND
      (name <> 'google_docs_stage2' OR checksum <> 'c439022d14c0d2091151b3e468d59d7981babfb2c2ec334ae182ddee47a15dc5')
  ) THEN
    RAISE EXCEPTION 'Unrecognized migration 7; native application migration aborted';
  END IF;
END;
$$;

CREATE TABLE native_application_profiles (
  root_account_id TEXT NOT NULL CHECK (btrim(root_account_id) <> ''),
  profile_id TEXT NOT NULL CHECK (profile_id ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
  name TEXT NOT NULL CHECK (btrim(name) <> ''),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (root_account_id, profile_id)
);

CREATE TABLE native_application_revisions (
  root_account_id TEXT NOT NULL,
  profile_id TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK (revision > 0),
  document JSONB NOT NULL CHECK (jsonb_typeof(document) = 'object'),
  created_by_user_id TEXT NOT NULL CHECK (btrim(created_by_user_id) <> ''),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (root_account_id, profile_id, revision),
  FOREIGN KEY (root_account_id, profile_id)
    REFERENCES native_application_profiles (root_account_id, profile_id),
  CHECK ((document->>'id' = profile_id) IS TRUE),
  CHECK ((document->'revision' = to_jsonb(revision)) IS TRUE),
  CHECK ((document->>'status' IN ('draft', 'testing', 'approved', 'retired')) IS TRUE)
);

CREATE TABLE native_application_assignments (
  root_account_id TEXT NOT NULL,
  profile_id TEXT NOT NULL,
  revision INTEGER,
  scope_type TEXT NOT NULL,
  course_id TEXT NOT NULL DEFAULT '',
  content_id TEXT NOT NULL DEFAULT '',
  policy TEXT NOT NULL,
  updated_by_user_id TEXT NOT NULL CHECK (btrim(updated_by_user_id) <> ''),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (root_account_id, profile_id, scope_type, course_id, content_id),
  FOREIGN KEY (root_account_id, profile_id)
    REFERENCES native_application_profiles (root_account_id, profile_id),
  FOREIGN KEY (root_account_id, profile_id, revision)
    REFERENCES native_application_revisions (root_account_id, profile_id, revision),
  CHECK (
    (scope_type = 'account' AND revision IS NOT NULL AND course_id = '' AND content_id = '' AND policy IN ('required', 'optional', 'blocked')) OR
    (scope_type = 'course' AND revision IS NULL AND btrim(course_id) <> '' AND content_id = '' AND policy IN ('selected', 'excluded')) OR
    (scope_type = 'assessment' AND revision IS NULL AND btrim(course_id) <> '' AND btrim(content_id) <> '' AND policy IN ('selected', 'excluded'))
  )
);

CREATE INDEX native_application_assignments_scope_idx
  ON native_application_assignments (root_account_id, scope_type, course_id, content_id);
