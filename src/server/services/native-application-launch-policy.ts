import type { VerifiedCourseLtiPrincipal } from "../security/verified-lti-principal.js";
import { isCanvasRestUserId } from "../security/verified-lti-principal.js";
import type { AdminCourseConnectionStore } from "../data/repository-contracts.js";
import type { AssessmentService } from "./assessment.service.js";
import type { CanvasApiService } from "./canvas-api.service.js";
import type { NativeApplicationCatalog, NativeApplicationScope } from "./native-application-catalog.js";
import { nativeApplicationLaunchScope } from "./native-application-launch-context.js";
import { NativeApplicationSnapshot, type NativeApplicationGrantReference } from "./native-application-snapshot.js";
import { canonicalSebConfigContentId } from "./seb-config-grant.service.js";
import { parseNewQuizContentId } from "../../shared/models.js";

interface LaunchPolicyDependencies {
  connections: Pick<AdminCourseConnectionStore, "get">;
  canvas: Pick<CanvasApiService, "getCanvasDomain" | "getAdminCourse" | "hasAccessToken">;
  assessments: Pick<AssessmentService, "getAssessmentRecord">;
  catalog: Pick<NativeApplicationCatalog, "resolve">;
}

// This checks institutional membership only. The caller must still enforce the
// existing LTI role, learner admission, and assessment access checks. The admin
// credential is never used to authorize a learner or returned to the caller.
export async function resolveNativeApplicationLaunchSnapshot(
  dependencies: LaunchPolicyDependencies,
  principal: VerifiedCourseLtiPrincipal,
  courseId: string,
  contentId: string
): Promise<NativeApplicationSnapshot> {
  return resolveVerifiedNativeApplicationSnapshot(
    dependencies,
    nativeApplicationLaunchScope(principal, courseId, contentId)
  );
}

// Also usable after a one-time grant has been consumed, with scope obtained
// exclusively from trusted server-side state, never query parameters alone.
export async function resolveVerifiedNativeApplicationSnapshot(
  dependencies: LaunchPolicyDependencies,
  scope: NativeApplicationScope
): Promise<NativeApplicationSnapshot> {
  const { rootAccountId, courseId, contentId } = structuredClone(scope);
  const canonicalId = canonicalSebConfigContentId(contentId);
  const parsed = canonicalId ? parseNewQuizContentId(canonicalId) : null;
  if (
    !isCanvasRestUserId(rootAccountId) ||
    !isCanvasRestUserId(courseId) ||
    !canonicalId ||
    canonicalId !== contentId ||
    (parsed && parsed.courseId !== courseId)
  ) {
    throw new Error("Invalid native application launch scope");
  }
  await verifyNativeApplicationCourse(dependencies, rootAccountId, courseId);
  const assessment = await dependencies.assessments.getAssessmentRecord(contentId);
  if (!assessment || assessment.id !== contentId || assessment.courseId !== courseId) {
    throw new Error("Native application assessment/course mismatch");
  }
  const verifiedScope = { rootAccountId, courseId, contentId };
  // Bootstrap is an administrative action; never initialize the catalog here.
  return new NativeApplicationSnapshot(verifiedScope, await dependencies.catalog.resolve(verifiedScope));
}

export async function verifyNativeApplicationCourse(
  dependencies: Pick<LaunchPolicyDependencies, "connections" | "canvas">,
  rootAccountId: string,
  courseId: string
): Promise<void> {
  if (!isCanvasRestUserId(rootAccountId) || !isCanvasRestUserId(courseId)) {
    throw new Error("Invalid native application course scope");
  }
  const id = `${rootAccountId}:${courseId}`;
  const connection = await dependencies.connections.get(id);
  if (
    !connection ||
    connection.id !== id ||
    connection.rootAccountId !== rootAccountId ||
    connection.courseId !== courseId ||
    connection.canvasOrigin !== dependencies.canvas.getCanvasDomain() ||
    !isCanvasRestUserId(connection.connectedByUserId)
  ) {
    throw new Error("Native application course connection is unavailable or inconsistent");
  }
  if (!(await dependencies.canvas.hasAccessToken(connection.connectedByUserId, "account_admin"))) {
    throw new Error("Native application administrative Canvas connection is unavailable");
  }
  const course = await dependencies.canvas.getAdminCourse(courseId, connection.connectedByUserId);
  // Fail closed if Canvas does not provide an explicit root. Do not infer it
  // from the account id or from signed LTI claims alone.
  if (course.id !== courseId || course.rootAccountId !== rootAccountId) {
    throw new Error("Native application course/account mismatch");
  }
}

// Recover the same effective policy from server-side grant metadata. Reject a
// changed policy instead of regenerating the file under different settings.
export async function recoverNativeApplicationGrantSnapshot(
  dependencies: LaunchPolicyDependencies,
  courseId: string,
  contentId: string,
  reference: NativeApplicationGrantReference
): Promise<NativeApplicationSnapshot> {
  const snapshot = await resolveVerifiedNativeApplicationSnapshot(dependencies, {
    rootAccountId: reference.rootAccountId,
    courseId,
    contentId
  });
  if (snapshot.digest !== reference.digest) {
    throw new Error("Native application grant policy changed");
  }
  return snapshot;
}
