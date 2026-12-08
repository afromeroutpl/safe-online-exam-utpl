// @vitest-environment node
import { describe, expect, it } from "vitest";
import { InMemoryNativeApplicationStore } from "../../src/server/data/in-memory-native-application-store.js";
import { NativeApplicationCatalog } from "../../src/server/services/native-application-catalog.js";
import { resolveNativeApplicationPolicy } from "../../src/server/services/native-application-policy.js";
import { ZOOM_APPLICATION_PROFILE } from "../../src/server/services/native-application-profiles.js";

const scope = { rootAccountId: "root-1", courseId: "101", contentId: "classicquiz_501" };
const account = {
  profileId: "zoom-workplace",
  scopeType: "account",
  courseId: "",
  contentId: "",
  revision: 1,
  policy: "required",
  updatedByUserId: "42"
} as const;
const course = {
  profileId: "zoom-workplace",
  scopeType: "course",
  courseId: "101",
  contentId: "",
  revision: null,
  policy: "selected",
  updatedByUserId: "43"
} as const;
async function setup() {
  const store = new InMemoryNativeApplicationStore();
  const catalog = new NativeApplicationCatalog(store);
  await catalog.initializeZoom(scope.rootAccountId, "42");
  return { store, catalog };
}

describe("Native application catalog", () => {
  it("initializes Zoom once even concurrently and preserves its exact policy", async () => {
    const store = new InMemoryNativeApplicationStore();
    const catalog = new NativeApplicationCatalog(store);
    expect(
      (await Promise.all([catalog.initializeZoom("root-1", "42"), catalog.initializeZoom("root-1", "42")])).sort()
    ).toEqual([false, true]);
    expect(await catalog.resolve(scope)).toEqual({
      revisions: [{ profileId: "zoom-workplace", revision: 1 }],
      policy: resolveNativeApplicationPolicy([ZOOM_APPLICATION_PROFILE])
    });
  });
  it("never overrides an explicitly blocked institutional assignment", async () => {
    const { store, catalog } = await setup();
    await store.saveAssignment("root-1", { ...account, policy: "blocked" });
    await store.saveAssignment("root-1", course);
    expect(await catalog.initializeZoom("root-1", "42")).toBe(false);
    expect(await catalog.resolve(scope)).toEqual({ revisions: [], policy: {} });
  });
  it("does not let a lower scope exclude required Zoom", async () => {
    const { store, catalog } = await setup();
    await store.saveAssignment("root-1", { ...course, policy: "excluded" });
    expect((await catalog.resolve(scope)).revisions).toHaveLength(1);
  });
  it("resolves optional selection with assessment precedence and course isolation", async () => {
    const { store, catalog } = await setup();
    await store.saveAssignment("root-1", { ...account, policy: "optional" });
    expect((await catalog.resolve(scope)).revisions).toHaveLength(0);
    await store.saveAssignment("root-1", course);
    expect((await catalog.resolve(scope)).revisions).toHaveLength(1);
    await store.saveAssignment("root-1", {
      ...course,
      scopeType: "assessment",
      contentId: scope.contentId,
      policy: "excluded"
    });
    expect((await catalog.resolve(scope)).revisions).toHaveLength(0);
    expect((await catalog.resolve({ ...scope, contentId: "classicquiz_502" })).revisions).toHaveLength(1);
    expect((await catalog.resolve({ ...scope, courseId: "102" })).revisions).toHaveLength(0);
  });
  it("allows only optional selections, including returning an assessment to course inheritance", async () => {
    const { catalog } = await setup();
    await expect(catalog.setZoomSelection(scope.rootAccountId, scope.courseId, "", "43", "excluded")).rejects.toThrow(
      "not optional"
    );
    await catalog.setZoomPolicy(scope.rootAccountId, "42", "optional");
    await catalog.setZoomSelection(scope.rootAccountId, scope.courseId, "", "43", "selected");
    await catalog.setZoomSelection(scope.rootAccountId, scope.courseId, scope.contentId, "43", "excluded");
    expect(await catalog.getZoomSelection(scope.rootAccountId, scope.courseId, scope.contentId)).toMatchObject({
      course: "selected",
      assessment: "excluded",
      enabled: false
    });
    await catalog.setZoomSelection(scope.rootAccountId, scope.courseId, scope.contentId, "43", "inherit");
    expect(await catalog.getZoomSelection(scope.rootAccountId, scope.courseId, scope.contentId)).toMatchObject({
      assessment: "inherit",
      enabled: true
    });
    await catalog.setZoomPolicy(scope.rootAccountId, "42", "blocked");
    expect((await catalog.resolve(scope)).revisions).toHaveLength(0);
    await expect(
      catalog.setZoomSelection(scope.rootAccountId, scope.courseId, scope.contentId, "43", "selected")
    ).rejects.toThrow("not optional");
  });
  it("rejects uninitialized accounts without falling back to Zoom", async () => {
    const { catalog } = await setup();
    await expect(catalog.resolve({ ...scope, rootAccountId: "root-2" })).rejects.toThrow("not initialized");
  });
  it("rejects unhomologated revisions even if marked approved", async () => {
    const { store, catalog } = await setup();
    await store.appendRevision("root-1", {
      profileId: account.profileId,
      revision: 2,
      document: { ...ZOOM_APPLICATION_PROFILE, revision: 2 },
      createdByUserId: "42"
    });
    await store.saveAssignment("root-1", { ...account, revision: 2 });
    await expect(catalog.resolve(scope)).rejects.toThrow("not homologated");
  });
  it("rejects a modified revision 1 and never repairs it by overwriting", async () => {
    const store = new InMemoryNativeApplicationStore();
    const catalog = new NativeApplicationCatalog(store);
    await store.createProfile("root-1", { profileId: account.profileId, name: "Zoom" });
    await store.appendRevision("root-1", {
      profileId: account.profileId,
      revision: 1,
      document: { ...ZOOM_APPLICATION_PROFILE, extra: true },
      createdByUserId: "42"
    });
    await store.saveAssignment("root-1", account);
    expect(await catalog.initializeZoom("root-1", "42")).toBe(false);
    await expect(catalog.resolve(scope)).rejects.toThrow("not homologated");
  });
});
