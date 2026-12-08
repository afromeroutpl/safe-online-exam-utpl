import type { PostgresDatabase } from "../postgres-client.js";
import {
  type NativeApplicationStore,
  type NativeApplicationCatalogRecord,
  type NativeApplicationRevisionRecord,
  type NativeApplicationAssignmentRecord,
  validateInitialNativeApplication,
  validateCatalogProfile,
  validateStoredRevision,
  validateStoredAssignment
} from "../native-application-store.js";

export class PostgresNativeApplicationStore implements NativeApplicationStore {
  constructor(private readonly database: PostgresDatabase) {}

  async initializeProfileIfAbsent(
    rootAccountId: string,
    profile: NativeApplicationCatalogRecord,
    revision: NativeApplicationRevisionRecord,
    assignment: NativeApplicationAssignmentRecord
  ): Promise<boolean> {
    validateInitialNativeApplication(rootAccountId, profile, revision, assignment);
    return this.database.withTransaction(async (client) => {
      const inserted = (await client.query(
        `INSERT INTO native_application_profiles (root_account_id, profile_id, name)
         VALUES ($1, $2, $3) ON CONFLICT (root_account_id, profile_id) DO NOTHING RETURNING profile_id`,
        [rootAccountId, profile.profileId, profile.name]
      )) as { rows: unknown[] };
      if (!inserted.rows.length) return false;
      await client.query(
        `INSERT INTO native_application_revisions (root_account_id, profile_id, revision, document, created_by_user_id)
         VALUES ($1, $2, $3, $4::jsonb, $5)`,
        [
          rootAccountId,
          revision.profileId,
          revision.revision,
          JSON.stringify(revision.document),
          revision.createdByUserId
        ]
      );
      await client.query(
        `INSERT INTO native_application_assignments
         (root_account_id, profile_id, revision, scope_type, course_id, content_id, policy, updated_by_user_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          rootAccountId,
          assignment.profileId,
          assignment.revision,
          assignment.scopeType,
          assignment.courseId,
          assignment.contentId,
          assignment.policy,
          assignment.updatedByUserId
        ]
      );
      return true;
    });
  }

  async createProfile(rootAccountId: string, profile: NativeApplicationCatalogRecord): Promise<void> {
    validateCatalogProfile(rootAccountId, profile);
    await this.database.query(
      "INSERT INTO native_application_profiles (root_account_id, profile_id, name) VALUES ($1, $2, $3)",
      [rootAccountId, profile.profileId, profile.name]
    );
  }

  async listProfiles(rootAccountId: string): Promise<NativeApplicationCatalogRecord[]> {
    return (
      await this.database.query<NativeApplicationCatalogRecord>(
        'SELECT profile_id AS "profileId", name FROM native_application_profiles WHERE root_account_id = $1 ORDER BY profile_id',
        [rootAccountId]
      )
    ).rows;
  }

  async appendRevision(rootAccountId: string, record: NativeApplicationRevisionRecord): Promise<void> {
    validateStoredRevision(rootAccountId, record);
    await this.database.query(
      `INSERT INTO native_application_revisions (root_account_id, profile_id, revision, document, created_by_user_id)
       VALUES ($1, $2, $3, $4::jsonb, $5)`,
      [rootAccountId, record.profileId, record.revision, JSON.stringify(record.document), record.createdByUserId]
    );
  }

  async listRevisions(rootAccountId: string, profileId: string): Promise<NativeApplicationRevisionRecord[]> {
    return (
      await this.database.query<NativeApplicationRevisionRecord>(
        `SELECT profile_id AS "profileId", revision, document, created_by_user_id AS "createdByUserId"
       FROM native_application_revisions WHERE root_account_id = $1 AND profile_id = $2 ORDER BY revision`,
        [rootAccountId, profileId]
      )
    ).rows;
  }

  async saveAssignment(rootAccountId: string, record: NativeApplicationAssignmentRecord): Promise<void> {
    validateStoredAssignment(rootAccountId, record);
    await this.database.query(
      `INSERT INTO native_application_assignments
       (root_account_id, profile_id, revision, scope_type, course_id, content_id, policy, updated_by_user_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (root_account_id, profile_id, scope_type, course_id, content_id) DO UPDATE SET
         revision = EXCLUDED.revision, policy = EXCLUDED.policy,
         updated_by_user_id = EXCLUDED.updated_by_user_id, updated_at = now()`,
      [
        rootAccountId,
        record.profileId,
        record.revision,
        record.scopeType,
        record.courseId,
        record.contentId,
        record.policy,
        record.updatedByUserId
      ]
    );
  }

  async clearScopedAssignment(
    rootAccountId: string,
    record: Extract<NativeApplicationAssignmentRecord, { revision: null }>
  ): Promise<void> {
    validateStoredAssignment(rootAccountId, record);
    if (record.revision !== null) throw new Error("Cannot clear an institutional assignment");
    await this.database.query(
      "DELETE FROM native_application_assignments WHERE root_account_id = $1 AND profile_id = $2 AND scope_type = $3 AND course_id = $4 AND content_id = $5 AND revision IS NULL",
      [rootAccountId, record.profileId, record.scopeType, record.courseId, record.contentId]
    );
  }

  async listAssignments(rootAccountId: string): Promise<NativeApplicationAssignmentRecord[]> {
    return (
      await this.database.query<NativeApplicationAssignmentRecord>(
        `SELECT profile_id AS "profileId", revision, scope_type AS "scopeType", course_id AS "courseId",
         content_id AS "contentId", policy, updated_by_user_id AS "updatedByUserId"
       FROM native_application_assignments WHERE root_account_id = $1 ORDER BY profile_id, scope_type, course_id, content_id`,
        [rootAccountId]
      )
    ).rows;
  }
}
