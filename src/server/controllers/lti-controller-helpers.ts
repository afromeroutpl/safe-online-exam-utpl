import { serverMessage } from "../http/server-i18n.js";
import type { Request } from "express";
import type { ContentItem, LtiLaunchData, Quiz } from "../../shared/models.js";
import { escapeHtml, renderFallbackHtml } from "../http/app-shell.js";
import { canonicalSebConfigContentId } from "../services/seb-config-grant.service.js";

export function describeLtiLaunchFailure(error: unknown): { logMessage: string; title: string; html: string } {
  const message = error instanceof Error ? error.message : "";
  if (/RS256 requires key modulusLength to be 2048 bits or larger/i.test(message)) {
    return {
      logMessage: "platform signing key modulus is below 2048 bits",
      title: serverMessage("server.lti.signingKeyTitle"),
      html: serverMessage("server.lti.signingKeyHtml")
    };
  }
  if (/LTI launch browser binding does not match the initiating login/i.test(message)) {
    return {
      logMessage: "browser transaction cookie was absent or did not match",
      title: serverMessage("server.lti.cookieTitle"),
      html: serverMessage("server.lti.cookieHtml")
    };
  }
  if (/Validated root-account launch is missing signed numeric account identifiers/i.test(message)) {
    return {
      logMessage: "root-account launch is missing signed numeric account identifiers",
      title: serverMessage("server.lti.adminConfigTitle"),
      html: serverMessage("server.lti.adminConfigHtml")
    };
  }
  if (/Validated root-account launch does not identify a Canvas root-account administrator/i.test(message)) {
    return {
      logMessage: "root-account administrator flag is absent or false",
      title: serverMessage("server.lti.rootAdminTitle"),
      html: serverMessage("server.lti.rootAdminHtml")
    };
  }
  if (/Validated root-account launch is missing a signed Canvas administrator role/i.test(message)) {
    return {
      logMessage: "root-account launch is missing a signed administrator role",
      title: serverMessage("server.lti.adminRoleTitle"),
      html: serverMessage("server.lti.adminRoleHtml")
    };
  }
  if (/Validated course launch is missing required course context/i.test(message)) {
    return {
      logMessage: "launch placement is missing course or administrator context",
      title: serverMessage("server.lti.placementTitle"),
      html: serverMessage("server.lti.placementHtml")
    };
  }
  return {
    logMessage: "token verification failed",
    title: serverMessage("server.lti.invalidLaunchTitle"),
    html: serverMessage("server.lti.invalidLaunchHtml")
  };
}

export function storeLaunchData(request: Request, launchData: LtiLaunchData): void {
  request.session!.launchData = launchData;
  request.session!.ltiLaunchData = launchData;
  const canvasUserId = launchData.canvasUserId || launchData.custom?.canvas_user_id || launchData.userId;
  request.session!.canvas_user_id = canvasUserId;
  request.session!.userId = canvasUserId;
  request.session!.user_id = canvasUserId;
  if (launchData.courseId) {
    request.session!.canvas_course_id = launchData.courseId;
    request.session!.courseId = launchData.courseId;
  }
}

export function sebLaunchContentIdFromTargetLinkUri(
  targetLinkUri: string | null | undefined,
  toolUrl: string
): string | null {
  try {
    const target = new URL(targetLinkUri || "");
    const tool = new URL(toolUrl);
    if (target.origin !== tool.origin || target.search || target.hash) {
      return null;
    }
    const match = target.pathname.match(/^\/seb\/launch\/([^/]{1,300})$/u);
    if (!match) {
      return null;
    }
    return canonicalSebConfigContentId(decodeURIComponent(match[1])) || null;
  } catch {
    return null;
  }
}

export function isAllowedTargetLinkUri(targetLinkUri: string, toolUrl: string): boolean {
  try {
    const target = new URL(targetLinkUri);
    const tool = new URL(toolUrl);
    return (
      target.origin === tool.origin &&
      (target.pathname === "/lti/launch" || /^\/seb\/launch\/[a-z0-9:_-]{1,300}$/iu.test(target.pathname))
    );
  } catch {
    return false;
  }
}

export function renderDeploymentConfigurationError(): string {
  return renderFallbackHtml(
    "LTI Deployment Configuration Required",
    [
      "<h1>LTI Deployment Configuration Required</h1>",
      "<p>Canvas launched this tool with a deployment ID that this service does not yet allow.</p>",
      "<p>This usually means the tool was installed in another Canvas course or account after the service was configured.</p>",
      "<h2>For the Canvas and service administrator</h2>",
      "<ol>",
      "<li>Find the installed external app's Canvas <code>deployment_id</code>. The Canvas External Tools API returns it for the course or account app.</li>",
      "<li>Add that ID to the service's <code>LTI_DEPLOYMENT_ID</code> allowlist without removing existing IDs.</li>",
      "<li>Deploy a new service revision, then reopen this tool from Canvas.</li>",
      "</ol>",
      "<p>For a deliberate self-service rollout, an administrator may instead set <code>LTI_DEPLOYMENT_ID_CHECKING_ENABLED=false</code>. That accepts any signed deployment from this configured Canvas issuer and client ID.</p>"
    ].join("")
  );
}

export function hasBoundedLtiLoginEnvelope(params: Record<string, string>): boolean {
  return (
    hasBoundedString(params.iss, 2_048) &&
    hasBoundedString(params.login_hint, 4_096) &&
    hasBoundedString(params.target_link_uri, 2_048) &&
    (!params.client_id || hasBoundedString(params.client_id, 512)) &&
    (!params.lti_deployment_id || hasBoundedString(params.lti_deployment_id, 512)) &&
    (!params.lti_message_hint || hasBoundedString(params.lti_message_hint, 8_192))
  );
}

function hasBoundedString(value: unknown, maxLength: number): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= maxLength;
}

export function isCrossSiteIframeNavigation(request: Request): boolean {
  const destination = request.header?.("sec-fetch-dest")?.trim().toLowerCase();
  const site = request.header?.("sec-fetch-site")?.trim().toLowerCase();
  return destination === "iframe" && site === "cross-site";
}

export function sessionValue<T>(request: Request, key: string): T | undefined {
  return (request.session as unknown as Record<string, unknown> | undefined)?.[key] as T | undefined;
}

export function quizView(quiz: Quiz): Record<string, unknown> {
  return {
    id: quiz.id,
    courseId: quiz.courseId,
    canvasQuizId: quiz.canvasQuizId,
    title: quiz.title,
    description: quiz.description,
    htmlUrl: quiz.htmlUrl,
    updatedAt: quiz.updatedAt,
    contentType: "CLASSIC_QUIZ",
    quizTypeDisplay: quiz.quizTypeDisplay || "Classic Quiz",
    published: quiz.published ?? null,
    publication: quiz.publication || null,
    unlockAt: quiz.unlockAt || null,
    lockAt: quiz.lockAt || null
  };
}

export function contentView(item: ContentItem): Record<string, unknown> {
  return {
    id: item.id,
    courseId: item.courseId,
    canvasQuizId: item.canvasId,
    assignmentId: item.assignmentId,
    title: item.title,
    description: item.description,
    htmlUrl: item.htmlUrl,
    contentType: item.contentType,
    quizTypeDisplay: item.quizTypeDisplay || (item.contentType === "NEW_QUIZ" ? "New Quiz" : item.contentType),
    published: item.published ?? null,
    publication: item.publication || null,
    unlockAt: item.unlockAt || null,
    lockAt: item.lockAt || null
  };
}

export function renderCanvasContentError(courseId: string, error: { status: number }): string {
  return renderFallbackHtml(
    serverMessage("server.lti.contentUnavailableTitle"),
    serverMessage("server.lti.contentUnavailableHtml", { courseId: escapeHtml(courseId), status: error.status })
  );
}
