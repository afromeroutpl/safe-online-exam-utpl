// Persistence-only contract. A stored document is not an authorized SEB profile.
// Runtime validation and account/course authorization belong to the future policy service.
export interface NativeApplicationCatalogRecord {
  profileId: string;
  name: string;
}

export interface NativeApplicationRevisionRecord {
  profileId: string;
  revision: number;
  document: unknown;
  createdByUserId: string;
}

export type NativeApplicationAssignmentRecord = {
  profileId: string;
  updatedByUserId: string;
} & (
  | { scopeType: "account"; courseId: ""; contentId: ""; revision: number; policy: "required" | "optional" | "blocked" }
  | { scopeType: "course"; courseId: string; contentId: ""; revision: null; policy: "selected" | "excluded" }
  | { scopeType: "assessment"; courseId: string; contentId: string; revision: null; policy: "selected" | "excluded" }
);

export interface NativeApplicationStore {
  initializeProfileIfAbsent(
    rootAccountId: string,
    profile: NativeApplicationCatalogRecord,
    revision: NativeApplicationRevisionRecord,
    assignment: NativeApplicationAssignmentRecord
  ): Promise<boolean>;
  createProfile(rootAccountId: string, profile: NativeApplicationCatalogRecord): Promise<void>;
  listProfiles(rootAccountId: string): Promise<NativeApplicationCatalogRecord[]>;
  appendRevision(rootAccountId: string, revision: NativeApplicationRevisionRecord): Promise<void>;
  listRevisions(rootAccountId: string, profileId: string): Promise<NativeApplicationRevisionRecord[]>;
  saveAssignment(rootAccountId: string, assignment: NativeApplicationAssignmentRecord): Promise<void>;
  clearScopedAssignment(
    rootAccountId: string,
    record: Extract<NativeApplicationAssignmentRecord, { revision: null }>
  ): Promise<void>;
  listAssignments(rootAccountId: string): Promise<NativeApplicationAssignmentRecord[]>;
}

export function validateCatalogProfile(rootAccountId: string, profile: NativeApplicationCatalogRecord): void {
  if (
    !nonempty(rootAccountId) ||
    typeof profile.profileId !== "string" ||
    !/^[a-z0-9][a-z0-9-]{0,63}$/u.test(profile.profileId) ||
    !nonempty(profile.name)
  ) {
    throw new Error("Invalid native application catalog identity");
  }
}

export function validateStoredRevision(rootAccountId: string, record: NativeApplicationRevisionRecord): void {
  const document = record.document as Record<string, unknown> | null;
  if (
    !nonempty(rootAccountId) ||
    !nonempty(record.createdByUserId) ||
    !Number.isInteger(record.revision) ||
    record.revision < 1 ||
    record.revision > 2147483647 ||
    !document ||
    Array.isArray(document) ||
    typeof document !== "object" ||
    document.id !== record.profileId ||
    document.revision !== record.revision ||
    typeof document.status !== "string" ||
    !["draft", "testing", "approved", "retired"].includes(document.status)
  ) {
    throw new Error("Invalid native application revision metadata");
  }
}

export function validateStoredAssignment(rootAccountId: string, record: NativeApplicationAssignmentRecord): void {
  const { scopeType, courseId, contentId, revision, policy } = record;
  const validScope =
    scopeType === "account"
      ? courseId === "" &&
        contentId === "" &&
        Number.isInteger(revision) &&
        revision > 0 &&
        revision <= 2147483647 &&
        ["required", "optional", "blocked"].includes(policy)
      : (scopeType === "course" || scopeType === "assessment") &&
        nonempty(courseId) &&
        (scopeType === "course" ? contentId === "" : nonempty(contentId)) &&
        revision === null &&
        ["selected", "excluded"].includes(policy);
  if (!nonempty(rootAccountId) || !nonempty(record.updatedByUserId) || !validScope) {
    throw new Error("Invalid native application assignment metadata");
  }
}

function nonempty(value: string): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

export function validateInitialNativeApplication(
  rootAccountId: string,
  profile: NativeApplicationCatalogRecord,
  revision: NativeApplicationRevisionRecord,
  assignment: NativeApplicationAssignmentRecord
): void {
  validateCatalogProfile(rootAccountId, profile);
  validateStoredRevision(rootAccountId, revision);
  validateStoredAssignment(rootAccountId, assignment);
  if (
    revision.profileId !== profile.profileId ||
    assignment.profileId !== profile.profileId ||
    assignment.scopeType !== "account" ||
    assignment.revision !== revision.revision
  ) {
    throw new Error("Invalid initial native application references");
  }
}
