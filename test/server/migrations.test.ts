// @vitest-environment node

import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { discoverMigrations, migrationDirectoryCandidates, runMigrations } from "../../src/server/data/migrations.js";
import { EXPECTED_SCHEMA_VERSION } from "../../src/server/data/schema.js";

const temporaryDirectories: string[] = [];

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("PostgreSQL migrations", () => {
  it("discovers ordered numeric migrations with stable SHA-256 checksums", () => {
    const directory = temporaryMigrationDirectory({
      "010_tenth.sql": "SELECT 10;\n",
      "002_second.sql": "SELECT 2;\n"
    });

    const first = discoverMigrations(directory);
    const second = discoverMigrations(directory);
    expect(first.map(({ version, name }) => ({ version, name }))).toEqual([
      { version: 2, name: "second" },
      { version: 10, name: "tenth" }
    ]);
    expect(first[0]?.checksum).toMatch(/^[a-f0-9]{64}$/u);
    expect(second.map((migration) => migration.checksum)).toEqual(first.map((migration) => migration.checksum));
  });

  it("rejects duplicate versions and malformed migration filenames", () => {
    expect(() =>
      discoverMigrations(
        temporaryMigrationDirectory({ "001_initial.sql": "SELECT 1;", "001_duplicate.sql": "SELECT 2;" })
      )
    ).toThrow("Duplicate PostgreSQL migration version 1");
    expect(() => discoverMigrations(temporaryMigrationDirectory({ "initial.sql": "SELECT 1;" }))).toThrow(
      "Invalid PostgreSQL migration filename: initial.sql"
    );
  });

  it("searches both source and built SQL asset locations", () => {
    const candidates = migrationDirectoryCandidates("/workspace/app").map((candidate) => candidate.replace(/\\/g, "/"));

    expect(candidates).toEqual([
      "/workspace/app/src/server/data/migrations",
      "/workspace/app/dist/server/server/data/migrations"
    ]);
  });

  it("declares the current schema including scalable administrator resources", () => {
    expect(EXPECTED_SCHEMA_VERSION).toBe(11);
    const migrations = discoverMigrations();
    expect(migrations.map((migration) => migration.version)).toEqual([1, 2, 3, 4, 5, 6, 8, 9, 10, 11]);
    expect(migrations.find((migration) => migration.version === 6)?.sql).toContain("admin_account_settings");
    expect(migrations.find((migration) => migration.version === 6)?.sql).toContain(
      "admin_course_connections_root_term_concluded_name_idx"
    );
  });

  it("reserves version 7 and includes the native application catalog", () => {
    const migration = discoverMigrations().find((migration) => migration.version === 8);
    expect(migration?.name).toBe("native_application_profiles");
    expect(migration?.sql).toContain("CREATE TABLE native_application_profiles");
    expect(migration?.sql).toContain("CREATE TABLE native_application_revisions");
    expect(migration?.sql).toContain("CREATE TABLE native_application_assignments");
  });

  it("locks, applies pending migrations transactionally, and unlocks", async () => {
    const directory = temporaryMigrationDirectory({ "001_initial.sql": "SELECT 'schema';" });
    const client = {
      query: vi
        .fn()
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValue({ rows: [] }),
      release: vi.fn()
    };
    const database = { connect: vi.fn().mockResolvedValue(client) };

    await runMigrations(database, directory);

    expect(client.query.mock.calls.map(([sql]) => sql)).toEqual(
      expect.arrayContaining(["BEGIN", "SELECT 'schema';", "COMMIT"])
    );
    expect(client.query.mock.calls.at(-1)?.[0]).toContain("pg_advisory_unlock");
    expect(client.release).toHaveBeenCalledOnce();
  });

  it("includes the approved IP authorization migration", () => {
    const migration = discoverMigrations().find((migration) => migration.version === 10);
    expect(migration?.name).toBe("seb_exam_ip_authorization");
    expect(migration?.checksum).toBe("103f9197d356cb8ac945f26780ee27dcd91d50b93c0d54489854468ac4d5a1ed");
    expect(migration?.sql).toContain("authorized_ip_address");
    expect(migration?.sql).toContain("previous_ip_address");
    expect(migration?.sql).toContain("authorized_by");
  });

  it("includes the exclusive SEB exam sessions migration", () => {
    const migration = discoverMigrations().find((migration) => migration.version === 9);

    expect(migration?.name).toBe("seb_exam_sessions");
    expect(migration?.checksum).toBe("e2516dff755b6f29e98d66db8354c9e2f7d6d3f4da38c3eef34ae2d7b562dbe8");
    expect(migration?.sql).toContain("CREATE TABLE seb_exam_sessions");
    expect(migration?.sql).toContain("CREATE TABLE seb_exam_session_events");
    expect(migration?.sql).toContain("CREATE UNIQUE INDEX seb_exam_sessions_exclusive_idx");
  });
});

function temporaryMigrationDirectory(files: Record<string, string>): string {
  const directory = mkdtempSync(join(tmpdir(), "seb-migrations-"));
  temporaryDirectories.push(directory);
  mkdirSync(directory, { recursive: true });
  for (const [name, sql] of Object.entries(files)) {
    writeFileSync(join(directory, name), sql, "utf8");
  }
  return directory;
}
