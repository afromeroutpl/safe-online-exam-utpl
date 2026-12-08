import {
  type NativeApplicationStore,
  type NativeApplicationCatalogRecord,
  type NativeApplicationRevisionRecord,
  type NativeApplicationAssignmentRecord,
  validateInitialNativeApplication,
  validateCatalogProfile,
  validateStoredRevision,
  validateStoredAssignment
} from "./native-application-store.js";

interface AccountCatalog {
  profiles: Map<string, NativeApplicationCatalogRecord>;
  revisions: Map<string, NativeApplicationRevisionRecord>;
  assignments: Map<string, NativeApplicationAssignmentRecord>;
}

export class InMemoryNativeApplicationStore implements NativeApplicationStore {
  private readonly accounts = new Map<string, AccountCatalog>();

  private account(rootAccountId: string): AccountCatalog {
    let account = this.accounts.get(rootAccountId);
    if (!account) {
      account = { profiles: new Map(), revisions: new Map(), assignments: new Map() };
      this.accounts.set(rootAccountId, account);
    }
    return account;
  }

  async initializeProfileIfAbsent(
    rootAccountId: string,
    profile: NativeApplicationCatalogRecord,
    revision: NativeApplicationRevisionRecord,
    assignment: NativeApplicationAssignmentRecord
  ): Promise<boolean> {
    validateInitialNativeApplication(rootAccountId, profile, revision, assignment);
    const account = this.account(rootAccountId);
    if (account.profiles.has(profile.profileId)) return false;
    const storedProfile = structuredClone(profile);
    const storedRevision = { ...revision, document: JSON.parse(JSON.stringify(revision.document)) as unknown };
    const storedAssignment = structuredClone(assignment);
    account.profiles.set(profile.profileId, storedProfile);
    account.revisions.set(JSON.stringify([revision.profileId, revision.revision]), storedRevision);
    account.assignments.set(assignmentKey(assignment), storedAssignment);
    return true;
  }

  async createProfile(rootAccountId: string, profile: NativeApplicationCatalogRecord): Promise<void> {
    validateCatalogProfile(rootAccountId, profile);
    const { profiles } = this.account(rootAccountId);
    if (profiles.has(profile.profileId)) throw new Error("Native application profile already exists");
    profiles.set(profile.profileId, structuredClone(profile));
  }

  async listProfiles(rootAccountId: string): Promise<NativeApplicationCatalogRecord[]> {
    return [...(this.accounts.get(rootAccountId)?.profiles.values() ?? [])]
      .sort((left, right) => compare(left.profileId, right.profileId))
      .map((record) => structuredClone(record));
  }

  async appendRevision(rootAccountId: string, record: NativeApplicationRevisionRecord): Promise<void> {
    validateStoredRevision(rootAccountId, record);
    const account = this.account(rootAccountId);
    const key = JSON.stringify([record.profileId, record.revision]);
    if (!account.profiles.has(record.profileId) || account.revisions.has(key)) {
      throw new Error("Native application revision cannot be appended");
    }
    account.revisions.set(key, { ...record, document: JSON.parse(JSON.stringify(record.document)) as unknown });
  }

  async listRevisions(rootAccountId: string, profileId: string): Promise<NativeApplicationRevisionRecord[]> {
    return [...(this.accounts.get(rootAccountId)?.revisions.values() ?? [])]
      .filter((record) => record.profileId === profileId)
      .sort((left, right) => left.revision - right.revision)
      .map((record) => structuredClone(record));
  }

  async saveAssignment(rootAccountId: string, record: NativeApplicationAssignmentRecord): Promise<void> {
    validateStoredAssignment(rootAccountId, record);
    const account = this.account(rootAccountId);
    if (
      !account.profiles.has(record.profileId) ||
      (record.revision !== null && !account.revisions.has(JSON.stringify([record.profileId, record.revision])))
    ) {
      throw new Error("Native application assignment references an unavailable profile or revision");
    }
    account.assignments.set(assignmentKey(record), structuredClone(record));
  }

  async clearScopedAssignment(
    rootAccountId: string,
    record: Extract<NativeApplicationAssignmentRecord, { revision: null }>
  ): Promise<void> {
    validateStoredAssignment(rootAccountId, record);
    if (record.revision !== null) throw new Error("Cannot clear an institutional assignment");
    this.accounts.get(rootAccountId)?.assignments.delete(assignmentKey(record));
  }

  async listAssignments(rootAccountId: string): Promise<NativeApplicationAssignmentRecord[]> {
    return [...(this.accounts.get(rootAccountId)?.assignments.values() ?? [])]
      .sort((left, right) => compare(assignmentKey(left), assignmentKey(right)))
      .map((record) => structuredClone(record));
  }
}

function assignmentKey(record: NativeApplicationAssignmentRecord): string {
  return JSON.stringify([record.profileId, record.scopeType, record.courseId, record.contentId]);
}

function compare(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}
