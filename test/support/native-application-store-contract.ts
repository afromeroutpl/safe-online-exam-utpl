import { describe, expect, it } from "vitest";
import type {
  NativeApplicationAssignmentRecord,
  NativeApplicationRevisionRecord,
  NativeApplicationStore
} from "../../src/server/data/native-application-store.js";
import { ZOOM_APPLICATION_PROFILE } from "../../src/server/services/native-application-profiles.js";

const profile = { profileId: "zoom-workplace", name: "Zoom Workplace" };
const revision: NativeApplicationRevisionRecord = {
  profileId: profile.profileId,
  revision: 1,
  document: ZOOM_APPLICATION_PROFILE,
  createdByUserId: "42"
};
const account: NativeApplicationAssignmentRecord = {
  profileId: profile.profileId,
  scopeType: "account",
  courseId: "",
  contentId: "",
  revision: 1,
  policy: "required",
  updatedByUserId: "42"
};
const course: NativeApplicationAssignmentRecord = {
  profileId: profile.profileId,
  scopeType: "course",
  courseId: "101",
  contentId: "",
  revision: null,
  policy: "selected",
  updatedByUserId: "43"
};
const assessment: NativeApplicationAssignmentRecord = {
  ...course,
  scopeType: "assessment",
  contentId: "classicquiz_501",
  policy: "excluded"
};

export function nativeApplicationStoreContract(getStore: () => NativeApplicationStore): void {
  async function seed(root: string): Promise<NativeApplicationStore> {
    const store = getStore();
    await store.createProfile(root, profile);
    await store.appendRevision(root, revision);
    return store;
  }

  describe("Native application store contract", () => {
    it("isolates catalog identities and revisions across root accounts", async () => {
      const store = await seed("catalog-a");
      await store.createProfile("catalog-b", { ...profile, name: "Other institution" });
      expect(await store.listProfiles("catalog-a")).toEqual([profile]);
      expect(await store.listProfiles("catalog-b")).toEqual([{ ...profile, name: "Other institution" }]);
      expect(await store.listProfiles("missing")).toEqual([]);
      expect(await store.listRevisions("catalog-b", profile.profileId)).toEqual([]);
      await expect(store.saveAssignment("catalog-b", account)).rejects.toThrow();
    });

    it("appends immutable revisions and returns independent copies", async () => {
      const store = await seed("revisions");
      const next = { ...revision, revision: 2, document: { ...ZOOM_APPLICATION_PROFILE, revision: 2 } };
      await store.appendRevision("revisions", next);
      await expect(store.appendRevision("revisions", revision)).rejects.toThrow();
      await expect(store.createProfile("revisions", profile)).rejects.toThrow();
      const revisions = await store.listRevisions("revisions", profile.profileId);
      expect(revisions).toEqual([revision, next]);
      (revisions[0]!.document as { status: string }).status = "retired";
      expect(await store.listRevisions("revisions", profile.profileId)).toEqual([revision, next]);
    });

    it("rejects invalid catalog and revision metadata and missing parents", async () => {
      const store = await seed("validation");
      await expect(store.createProfile("validation", { profileId: "../bad", name: "Bad" })).rejects.toThrow();
      await expect(store.appendRevision("missing", revision)).rejects.toThrow();
      await expect(store.appendRevision("validation", { ...revision, revision: 3 })).rejects.toThrow();
      await expect(store.appendRevision("validation", { ...revision, revision: 3, document: null })).rejects.toThrow();
      await expect(
        store.appendRevision("validation", {
          ...revision,
          revision: 3,
          document: { ...ZOOM_APPLICATION_PROFILE, revision: 3, status: "unknown" }
        })
      ).rejects.toThrow();
    });

    it("stores independent account, course and assessment assignments", async () => {
      const store = await seed("assignments");
      await store.saveAssignment("assignments", account);
      await store.saveAssignment("assignments", course);
      await store.saveAssignment("assignments", assessment);
      expect(await store.listAssignments("assignments")).toEqual([account, assessment, course]);
      await store.saveAssignment("assignments", { ...account, policy: "optional" });
      expect(await store.listAssignments("assignments")).toEqual([
        { ...account, policy: "optional" },
        assessment,
        course
      ]);
      expect(await store.listAssignments("missing")).toEqual([]);
    });

    it("clears only the exact lower-scope assignment", async () => {
      const store = await seed("clear-scope");
      await store.saveAssignment("clear-scope", account);
      await store.saveAssignment("clear-scope", course);
      await store.saveAssignment("clear-scope", assessment);
      await store.clearScopedAssignment(
        "other-root",
        assessment as Extract<NativeApplicationAssignmentRecord, { revision: null }>
      );
      expect(await store.listAssignments("clear-scope")).toHaveLength(3);
      await store.clearScopedAssignment(
        "clear-scope",
        assessment as Extract<NativeApplicationAssignmentRecord, { revision: null }>
      );
      expect(await store.listAssignments("clear-scope")).toEqual([account, course]);
    });
    it("rejects unknown revisions and invalid scope combinations", async () => {
      const store = await seed("scope-validation");
      await expect(store.saveAssignment("scope-validation", { ...account, revision: 99 })).rejects.toThrow();
      await expect(store.saveAssignment("scope-validation", { ...course, revision: 1 } as never)).rejects.toThrow();
      await expect(
        store.saveAssignment("scope-validation", { ...account, policy: "selected" } as never)
      ).rejects.toThrow();
      await expect(store.saveAssignment("scope-validation", { ...assessment, contentId: "" })).rejects.toThrow();
      await expect(
        store.saveAssignment("scope-validation", { ...course, policy: "required" } as never)
      ).rejects.toThrow();
      expect(await store.listAssignments("scope-validation")).toEqual([]);
    });
  });
}
