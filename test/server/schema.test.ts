// @vitest-environment node

import { describe, expect, it, vi } from "vitest";
import {
  GOOGLE_DOCS_STAGE2_V7_SCHEMA_COMPATIBILITY_PROFILE,
  STRICT_DATABASE_SCHEMA_COMPATIBILITY_PROFILE
} from "../../src/server/data/schema-compatibility.js";
import { discoverMigrations } from "../../src/server/data/migrations.js";
import { assertSchemaReady } from "../../src/server/data/schema.js";

const V7_CHECKSUM = "c439022d14c0d2091151b3e468d59d7981babfb2c2ec334ae182ddee47a15dc5";

function databaseWithMigrations(migrations: Array<{ version: number; name: string; checksum: string }>): {
  query: ReturnType<typeof vi.fn>;
} {
  return { query: vi.fn().mockResolvedValue({ rows: migrations }) };
}

describe("PostgreSQL schema readiness", () => {
  const baseline = Array.from({ length: 6 }, (_, index) => ({
    version: index + 1,
    name: `migration_${index + 1}`,
    checksum: `checksum-${index + 1}`
  }));

  const googleDocsStage2 = {
    version: 7,
    name: "google_docs_stage2",
    checksum: V7_CHECKSUM
  };

  const nativeApplications = discoverMigrations().find((migration) => migration.version === 8)!;

  const examSessions = discoverMigrations().find((migration) => migration.version === 9)!;

  const ipAuthorization = discoverMigrations().find((migration) => migration.version === 10)!;
  const attempts = discoverMigrations().find((migration) => migration.version === 11)!;
  const current = [...baseline, nativeApplications, examSessions, ipAuthorization, attempts];

  it("requires migration 11 and accepts the current strict schema", async () => {
    await expect(assertSchemaReady(databaseWithMigrations(current) as never)).resolves.toBeUndefined();

    await expect(assertSchemaReady(databaseWithMigrations(baseline) as never)).rejects.toThrow(
      "PostgreSQL schema version 6 does not match required version 11"
    );

    await expect(assertSchemaReady(databaseWithMigrations([...baseline, googleDocsStage2]) as never)).rejects.toThrow(
      "PostgreSQL schema version 7 does not match required version 11"
    );

    await expect(assertSchemaReady(databaseWithMigrations([...baseline, nativeApplications]) as never)).rejects.toThrow(
      "PostgreSQL schema version 8 does not match required version 11"
    );
  });

  it("accepts the verified Google Docs migration only in its explicit profile", async () => {
    const combined = [...baseline, googleDocsStage2, nativeApplications, examSessions, ipAuthorization, attempts];

    await expect(assertSchemaReady(databaseWithMigrations(combined) as never)).rejects.toThrow("migration 7");

    await expect(
      assertSchemaReady(databaseWithMigrations(combined) as never, GOOGLE_DOCS_STAGE2_V7_SCHEMA_COMPATIBILITY_PROFILE)
    ).resolves.toBeUndefined();

    await expect(
      assertSchemaReady(
        databaseWithMigrations([
          ...baseline,
          { ...googleDocsStage2, checksum: "different" },
          nativeApplications,
          examSessions,
          ipAuthorization,
          attempts
        ]) as never,
        GOOGLE_DOCS_STAGE2_V7_SCHEMA_COMPATIBILITY_PROFILE
      )
    ).rejects.toThrow("migration 7");
  });

  it("rejects an unexpected checksum or name for migration 8", async () => {
    await expect(
      assertSchemaReady(
        databaseWithMigrations([
          ...baseline,
          { ...nativeApplications, checksum: "different" },
          examSessions,
          ipAuthorization,
          attempts
        ]) as never
      )
    ).rejects.toThrow("approved checksum and name");

    await expect(
      assertSchemaReady(
        databaseWithMigrations([
          ...baseline,
          { ...nativeApplications, name: "other" },
          examSessions,
          ipAuthorization,
          attempts
        ]) as never
      )
    ).rejects.toThrow("approved checksum and name");
  });

  it("rejects an unexpected checksum or name for migration 9", async () => {
    await expect(
      assertSchemaReady(
        databaseWithMigrations([
          ...baseline,
          nativeApplications,
          { ...examSessions, checksum: "different" },
          ipAuthorization,
          attempts
        ]) as never
      )
    ).rejects.toThrow("approved checksum and name");

    await expect(
      assertSchemaReady(
        databaseWithMigrations([
          ...baseline,
          nativeApplications,
          { ...examSessions, name: "other" },
          ipAuthorization,
          attempts
        ]) as never
      )
    ).rejects.toThrow("approved checksum and name");
  });

  it("rejects migration 9 when migration 8 is missing", async () => {
    await expect(
      assertSchemaReady(databaseWithMigrations([...baseline, examSessions, ipAuthorization, attempts]) as never)
    ).rejects.toThrow("native application migration");
  });

  it("rejects future migrations and unsupported compatibility profiles", async () => {
    await expect(
      assertSchemaReady(
        databaseWithMigrations([...current, { version: 12, name: "future", checksum: "future" }]) as never
      )
    ).rejects.toThrow("PostgreSQL schema version 12 does not match required version 11");

    await expect(assertSchemaReady(databaseWithMigrations(current) as never, "accept-anything")).rejects.toThrow(
      "Unsupported PostgreSQL schema compatibility profile"
    );
  });

  it("rejects schema 9 without IP authorization migration", async () => {
    await expect(
      assertSchemaReady(databaseWithMigrations([...baseline, nativeApplications, examSessions]) as never)
    ).rejects.toThrow("PostgreSQL schema version 9 does not match required version 11");
  });

  it("rejects an unexpected checksum or name for migration 10", async () => {
    for (const invalid of [
      { ...ipAuthorization, checksum: "different" },
      { ...ipAuthorization, name: "other" }
    ]) {
      await expect(
        assertSchemaReady(
          databaseWithMigrations([...baseline, nativeApplications, examSessions, invalid, attempts]) as never
        )
      ).rejects.toThrow("IP authorization migration does not match the approved checksum and name");
    }
  });

  it("rejects migration 10 when migration 9 is missing", async () => {
    await expect(
      assertSchemaReady(databaseWithMigrations([...baseline, nativeApplications, ipAuthorization, attempts]) as never)
    ).rejects.toThrow("SEB exam sessions migration");
  });

  it("retains explicit strict profile behavior", async () => {
    await expect(
      assertSchemaReady(databaseWithMigrations(current) as never, STRICT_DATABASE_SCHEMA_COMPATIBILITY_PROFILE)
    ).resolves.toBeUndefined();
  });
});
