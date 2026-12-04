import type { NativeApplicationAssignmentRecord, NativeApplicationStore } from "../data/native-application-store.js";
import type {
  NativeApplicationProfile,
  ResolvedNativeApplicationPolicy
} from "../../shared/models/native-applications.js";
import { resolveNativeApplicationPolicy } from "./native-application-policy.js";
import { ZOOM_APPLICATION_PROFILE } from "./native-application-profiles.js";

export interface NativeApplicationScope {
  rootAccountId: string;
  courseId: string;
  contentId: string;
}

export interface ResolvedNativeApplicationCatalog {
  revisions: { profileId: string; revision: number }[];
  policy: ResolvedNativeApplicationPolicy;
}

// Internal service only. Callers must independently authorize the actor and
// verify course/account membership. Not wired to HTTP or launch flows in alpha.2B.
export class NativeApplicationCatalog {
  constructor(private readonly store: NativeApplicationStore) {}

  async initializeZoom(rootAccountId: string, actorId: string): Promise<boolean> {
    const profile = ZOOM_APPLICATION_PROFILE;
    return this.store.initializeProfileIfAbsent(
      rootAccountId,
      { profileId: profile.id, name: "Zoom Workplace" },
      { profileId: profile.id, revision: profile.revision, document: profile, createdByUserId: actorId },
      {
        profileId: profile.id,
        revision: profile.revision,
        scopeType: "account",
        courseId: "",
        contentId: "",
        policy: "required",
        updatedByUserId: actorId
      }
    );
  }

  async resolve(scope: NativeApplicationScope): Promise<ResolvedNativeApplicationCatalog> {
    if ([scope.rootAccountId, scope.courseId, scope.contentId].some((id) => !id.trim())) {
      throw new Error("Invalid native application scope");
    }
    const assignments = await this.store.listAssignments(scope.rootAccountId);
    const account = assignments.filter((entry) => entry.scopeType === "account");
    // Missing initialization is not equivalent to an explicitly blocked profile.
    if (!account.some((entry) => entry.profileId === ZOOM_APPLICATION_PROFILE.id)) {
      throw new Error("Native application catalog is not initialized");
    }
    const selected: NativeApplicationProfile[] = [];
    for (const entry of account.sort((a, b) => (a.profileId < b.profileId ? -1 : a.profileId > b.profileId ? 1 : 0))) {
      if (entry.scopeType !== "account" || entry.policy === "blocked") continue;
      if (entry.policy === "optional" && !isSelected(assignments, entry.profileId, scope)) continue;
      const records = await this.store.listRevisions(scope.rootAccountId, entry.profileId);
      const revision = records.find((record) => record.revision === entry.revision);
      if (!revision) throw new Error("Native application revision is unavailable");
      // Only the previously tested built-in profile can cross the trust boundary
      // until a separate technical homologation/validation workflow exists.
      if (
        entry.profileId !== ZOOM_APPLICATION_PROFILE.id ||
        entry.revision !== ZOOM_APPLICATION_PROFILE.revision ||
        canonicalJson(revision.document) !== canonicalJson(ZOOM_APPLICATION_PROFILE)
      ) {
        throw new Error("Native application revision is not homologated by this release");
      }
      selected.push(structuredClone(ZOOM_APPLICATION_PROFILE));
    }
    return {
      revisions: selected.map((profile) => ({ profileId: profile.id, revision: profile.revision })),
      policy: resolveNativeApplicationPolicy(selected)
    };
  }
}

function isSelected(
  assignments: readonly NativeApplicationAssignmentRecord[],
  profileId: string,
  scope: NativeApplicationScope
): boolean {
  const assessment = assignments.find(
    (entry) =>
      entry.profileId === profileId &&
      entry.scopeType === "assessment" &&
      entry.courseId === scope.courseId &&
      entry.contentId === scope.contentId
  );
  const course = assignments.find(
    (entry) => entry.profileId === profileId && entry.scopeType === "course" && entry.courseId === scope.courseId
  );
  return (assessment ?? course)?.policy === "selected";
}

// JSONB does not preserve object key order. Compare values structurally while
// preserving array order; use the trusted original for SEB serialization.
function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "undefined";
}
