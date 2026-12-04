// @vitest-environment node

import { afterAll, beforeAll, expect, it } from "vitest";
import { runMigrations } from "../../src/server/data/migrations.js";
import { PostgresNativeApplicationStore } from "../../src/server/data/postgres/native-application-store.js";
import { nativeApplicationStoreContract } from "../support/native-application-store-contract.js";
import { createPostgresTestDatabase, type PostgresTestDatabase } from "./helpers.js";

let testDatabase: PostgresTestDatabase;
let store: PostgresNativeApplicationStore;

beforeAll(async () => {
  testDatabase = await createPostgresTestDatabase();
  await runMigrations(testDatabase.database);
  store = new PostgresNativeApplicationStore(testDatabase.database);
});

afterAll(async () => {
  await testDatabase?.cleanup();
});

nativeApplicationStoreContract(() => store);

it("enforces assignment scope and tenant foreign keys even in direct SQL", async () => {
  await store.createProfile("direct-sql", { profileId: "app", name: "App" });
  await store.appendRevision("direct-sql", {
    profileId: "app",
    revision: 1,
    document: { id: "app", revision: 1, status: "approved" },
    createdByUserId: "42"
  });
  await store.createProfile("another-account", { profileId: "app", name: "App" });
  const sql = `INSERT INTO native_application_assignments
    (root_account_id, profile_id, revision, scope_type, course_id, content_id, policy, updated_by_user_id)
    VALUES ($1, 'app', 1, $2, $3, '', $4, '42')`;
  await expect(testDatabase.database.query(sql, ["direct-sql", "course", "101", "selected"])).rejects.toMatchObject({
    code: "23514"
  });
  await expect(testDatabase.database.query(sql, ["another-account", "account", "", "required"])).rejects.toMatchObject({
    code: "23503"
  });
});

it("initializes the built-in Zoom profile atomically and never overwrites an existing policy", async () => {
  const { NativeApplicationCatalog } = await import("../../src/server/services/native-application-catalog.js");

  const catalog = new NativeApplicationCatalog(store);
  const root = "catalog-bootstrap";

  expect((await Promise.all([catalog.initializeZoom(root, "42"), catalog.initializeZoom(root, "42")])).sort()).toEqual([
    false,
    true
  ]);

  const scope = {
    rootAccountId: root,
    courseId: "101",
    contentId: "classicquiz_501"
  };

  expect((await catalog.resolve(scope)).revisions).toEqual([
    {
      profileId: "zoom-workplace",
      revision: 1
    }
  ]);

  await store.saveAssignment(root, {
    profileId: "zoom-workplace",
    revision: 1,
    scopeType: "account",
    courseId: "",
    contentId: "",
    policy: "blocked",
    updatedByUserId: "42"
  });

  expect(await catalog.initializeZoom(root, "42")).toBe(false);

  expect(await catalog.resolve(scope)).toEqual({
    revisions: [],
    policy: {}
  });
});
