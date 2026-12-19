import type { PostgresDatabase } from "./postgres-client.js";
import {
  GOOGLE_DOCS_STAGE2_V7_SCHEMA_COMPATIBILITY_PROFILE,
  isDatabaseSchemaCompatibilityProfile,
  STRICT_DATABASE_SCHEMA_COMPATIBILITY_PROFILE
} from "./schema-compatibility.js";

export const EXPECTED_SCHEMA_VERSION = 11;

const NATIVE_APPLICATION_MIGRATION = {
  version: 8,
  name: "native_application_profiles",
  checksum: "11bd5b12ec938a58d2463f42cd45cfa8784c861e5905c1d0ffb8ce13f1d2ec23"
} as const;

const SEB_EXAM_SESSIONS_MIGRATION = {
  version: 9,
  name: "seb_exam_sessions",
  checksum: "e2516dff755b6f29e98d66db8354c9e2f7d6d3f4da38c3eef34ae2d7b562dbe8"
} as const;

const IP_AUTHORIZATION_MIGRATION = {
  version: 10,
  name: "seb_exam_ip_authorization",
  checksum: "103f9197d356cb8ac945f26780ee27dcd91d50b93c0d54489854468ac4d5a1ed"
} as const;

const GOOGLE_DOCS_STAGE2_V7_MIGRATION = {
  version: 7,
  name: "google_docs_stage2",
  checksum: "c439022d14c0d2091151b3e468d59d7981babfb2c2ec334ae182ddee47a15dc5"
} as const;

interface AppliedMigration {
  version: number;
  name: string;
  checksum: string;
}

export async function assertSchemaReady(
  database: Pick<PostgresDatabase, "query">,
  compatibilityProfile = STRICT_DATABASE_SCHEMA_COMPATIBILITY_PROFILE
): Promise<void> {
  if (!isDatabaseSchemaCompatibilityProfile(compatibilityProfile)) {
    throw new Error(`Unsupported PostgreSQL schema compatibility profile: ${compatibilityProfile}`);
  }

  let appliedMigrations: AppliedMigration[];

  try {
    const result = await database.query<AppliedMigration>(
      "SELECT version, name, checksum FROM schema_migrations ORDER BY version"
    );
    appliedMigrations = result.rows.map((row) => ({
      ...row,
      version: Number(row.version)
    }));
  } catch (error) {
    throw new Error("PostgreSQL schema is unavailable; run the database migrations", { cause: error });
  }

  const version = appliedMigrations.at(-1)?.version ?? 0;

  if (version !== EXPECTED_SCHEMA_VERSION) {
    throw new Error(`PostgreSQL schema version ${version} does not match required version ${EXPECTED_SCHEMA_VERSION}`);
  }

  const nativeApplication = appliedMigrations.find(({ version }) => version === NATIVE_APPLICATION_MIGRATION.version);

  if (
    nativeApplication?.name !== NATIVE_APPLICATION_MIGRATION.name ||
    nativeApplication.checksum !== NATIVE_APPLICATION_MIGRATION.checksum
  ) {
    throw new Error("PostgreSQL native application migration does not match the approved checksum and name");
  }

  const examSessions = appliedMigrations.find(({ version }) => version === SEB_EXAM_SESSIONS_MIGRATION.version);

  if (
    examSessions?.name !== SEB_EXAM_SESSIONS_MIGRATION.name ||
    examSessions.checksum !== SEB_EXAM_SESSIONS_MIGRATION.checksum
  ) {
    throw new Error("PostgreSQL SEB exam sessions migration does not match the approved checksum and name");
  }

  const ipAuthorization = appliedMigrations.find(({ version }) => version === 10);
  if (
    ipAuthorization?.name !== IP_AUTHORIZATION_MIGRATION.name ||
    ipAuthorization.checksum !== IP_AUTHORIZATION_MIGRATION.checksum
  ) {
    throw new Error("PostgreSQL IP authorization migration does not match the approved checksum and name");
  }

  const attempts = appliedMigrations.find(({ version }) => version === 11);
  if (
    attempts?.name !== "seb_exam_attempts" ||
    attempts.checksum !== "73d5069745cdbd75a7bdfd57348aea6a31422c1168cfe156c9c70242660cfc93"
  ) {
    throw new Error("PostgreSQL SEB exam attempts migration does not match the approved checksum and name");
  }

  const optional = appliedMigrations.find(({ version }) => version === GOOGLE_DOCS_STAGE2_V7_MIGRATION.version);

  if (
    optional &&
    (compatibilityProfile !== GOOGLE_DOCS_STAGE2_V7_SCHEMA_COMPATIBILITY_PROFILE ||
      optional.name !== GOOGLE_DOCS_STAGE2_V7_MIGRATION.name ||
      optional.checksum !== GOOGLE_DOCS_STAGE2_V7_MIGRATION.checksum)
  ) {
    throw new Error("PostgreSQL schema contains an unauthorized or unrecognized migration 7");
  }
}
