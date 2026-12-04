import type { PostgresDatabase } from "./postgres-client.js";
import {
  GOOGLE_DOCS_STAGE2_V7_SCHEMA_COMPATIBILITY_PROFILE,
  isDatabaseSchemaCompatibilityProfile,
  STRICT_DATABASE_SCHEMA_COMPATIBILITY_PROFILE
} from "./schema-compatibility.js";

export const EXPECTED_SCHEMA_VERSION = 8;
const NATIVE_APPLICATION_MIGRATION = {
  name: "native_application_profiles",
  checksum: "11bd5b12ec938a58d2463f42cd45cfa8784c861e5905c1d0ffb8ce13f1d2ec23"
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
    appliedMigrations = result.rows.map((row) => ({ ...row, version: Number(row.version) }));
  } catch (error) {
    throw new Error("PostgreSQL schema is unavailable; run the database migrations", { cause: error });
  }

  const version = appliedMigrations.at(-1)?.version ?? 0;
  if (version !== EXPECTED_SCHEMA_VERSION) {
    throw new Error(`PostgreSQL schema version ${version} does not match required version ${EXPECTED_SCHEMA_VERSION}`);
  }
  const latest = appliedMigrations.at(-1);
  if (latest?.name !== NATIVE_APPLICATION_MIGRATION.name || latest.checksum !== NATIVE_APPLICATION_MIGRATION.checksum) {
    throw new Error("PostgreSQL native application migration does not match the approved checksum and name");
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
