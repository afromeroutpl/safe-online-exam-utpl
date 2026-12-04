import type { VerifiedCourseLtiPrincipal } from "../security/verified-lti-principal.js";
import { isCanvasRestUserId } from "../security/verified-lti-principal.js";
import type { NativeApplicationScope } from "./native-application-catalog.js";
import { canonicalSebConfigContentId } from "./seb-config-grant.service.js";
import { parseNewQuizContentId } from "../../shared/models.js";

// Signed deployment metadata is a candidate scope, not an authorization decision.
// Do not use it to initialize a catalog or issue a grant without independently
// checking course/account membership and existing learner authorization.
export function nativeApplicationLaunchScope(
  principal: VerifiedCourseLtiPrincipal,
  courseId: string,
  contentId: string
): NativeApplicationScope {
  const rootAccountId = principal.custom.canvas_root_account_id;
  if (
    !isCanvasRestUserId(courseId) ||
    principal.courseId !== courseId ||
    principal.custom.canvas_course_id !== courseId ||
    !isCanvasRestUserId(rootAccountId) ||
    (principal.rootAccountId !== undefined && principal.rootAccountId !== rootAccountId)
  ) {
    throw new Error("Native application launch scope is unavailable or inconsistent");
  }
  const canonicalId = canonicalSebConfigContentId(contentId);
  const parsed = canonicalId ? parseNewQuizContentId(canonicalId) : null;
  if (!canonicalId || (parsed && parsed.courseId !== courseId)) {
    throw new Error("Native application assessment/course mismatch");
  }
  return { rootAccountId, courseId, contentId: canonicalId };
}
