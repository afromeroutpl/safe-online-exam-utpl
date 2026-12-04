import type { Request } from "express";
import type { SebContentCoordinator } from "../controllers/seb-content-coordinator.js";
import type { AdminAuthorizationService } from "./admin-authorization.service.js";
import type { AssessmentService } from "./assessment.service.js";
import type { NativeApplicationCatalog } from "./native-application-catalog.js";
import { canonicalSebConfigContentId } from "./seb-config-grant.service.js";
import type { SebConfigKeyService } from "./seb-config-key.service.js";

// Internal integration probe only. Do not expose as a download or launch route.
// The normal launch path retains its built-in profile until grants, fingerprints,
// caches and active-session behavior use the same policy snapshot.
export async function previewInstitutionalNativePolicy(
  dependencies: {
    authorization: Pick<AdminAuthorizationService, "requireAdminForCourse">;
    assessments: Pick<AssessmentService, "getAssessmentRecord">;
    catalog: NativeApplicationCatalog;
    coordinator: Pick<SebContentCoordinator, "generatePlainConfigUncached">;
    configKey: Pick<SebConfigKeyService, "computeConfigKey">;
  },
  request: Request,
  courseId: string,
  contentId: string
): Promise<{ revisions: { profileId: string; revision: number }[]; configKey: string }> {
  // Initialization writes data: require the existing mutation integrity checks.
  const { principal, course } = await dependencies.authorization.requireAdminForCourse(request, courseId, true);
  if (course.id !== courseId || course.rootAccountId !== principal.rootAccountId) {
    throw new Error("Native application course/account mismatch");
  }
  const canonicalId = canonicalSebConfigContentId(contentId);
  if (!canonicalId) throw new Error("Invalid native application assessment");
  const record = await dependencies.assessments.getAssessmentRecord(canonicalId);
  if (!record || record.courseId !== courseId || record.id !== canonicalId) {
    throw new Error("Native application assessment/course mismatch");
  }
  await dependencies.catalog.initializeZoom(principal.rootAccountId, principal.canvasUserId);
  const resolved = await dependencies.catalog.resolve({
    rootAccountId: principal.rootAccountId,
    courseId,
    contentId: canonicalId
  });
  const plain = await dependencies.coordinator.generatePlainConfigUncached(
    courseId,
    canonicalId,
    undefined,
    undefined,
    resolved.policy
  );
  // Never return the plain plist (it contains sensitive assessment settings).
  return { revisions: resolved.revisions, configKey: dependencies.configKey.computeConfigKey(plain) };
}
