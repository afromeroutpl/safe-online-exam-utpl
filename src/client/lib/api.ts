import { getLocale, t } from "./i18n.js";
import { translate } from "../../shared/i18n/index.js";
import { sebPasswordPolicyMessage, type SebPasswordPolicyViolation } from "../../shared/seb-password-policy.js";
import { formatMessage } from "./i18n-format.js";
import { ClientRequestError, OnboardingRecovery } from "../types.js";

export function redirectForAuth(body: Record<string, any>): boolean {
  if (body.requiresAuth && body.authUrl) {
    window.location.href = body.authUrl;
    return true;
  }
  return false;
}

export function actionHeaders(authToken?: string): HeadersInit {
  return authToken ? { "x-auth-token": authToken } : {};
}

export function safeSameOriginNavigationTarget(value: unknown, fallback: string): string {
  if (typeof value !== "string") {
    return fallback;
  }
  try {
    const url = new URL(value, window.location.origin);
    return url.origin === window.location.origin && !url.pathname.startsWith("//")
      ? `${url.pathname}${url.search}${url.hash}`
      : fallback;
  } catch {
    return fallback;
  }
}

export async function persistStudentReadinessPromptDismissal(authToken?: string): Promise<void> {
  const body = await requestJson("/api/seb/session-readiness/dismiss", {
    method: "POST",
    headers: actionHeaders(authToken)
  });
  if (!body.success) {
    throw clientRequestError(
      typeof body.error_code === "string" ? body.error_code : undefined,
      undefined,
      apiErrorDetail(body.message)
    );
  }
}

export async function requestJson(url: string, init?: RequestInit): Promise<Record<string, any>> {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch {
    throw clientRequestError("NETWORK_ERROR", 0);
  }
  const contentType = response.headers.get("content-type") || "";
  let body: Record<string, any> = {};
  if (contentType.includes("application/json")) {
    try {
      body = (await response.json()) as Record<string, any>;
    } catch {
      body = {};
    }
  }
  if (!response.ok) {
    throw clientRequestError(
      typeof body.error_code === "string" ? body.error_code : undefined,
      response.status,
      response.status < 500 ? apiErrorDetail(body.message) : undefined
    );
  }
  return body;
}

export function errorMessage(error: unknown, fallback: string): string {
  const candidate = error as ClientRequestError | undefined;
  return safeErrorMessage(candidate?.code, candidate?.status, fallback, candidate?.detail);
}

export function apiMessage(body: Record<string, any>, fallback: string): string {
  return safeErrorMessage(
    typeof body.error_code === "string" ? body.error_code : undefined,
    undefined,
    fallback,
    apiErrorDetail(body.message)
  );
}

export function clientRequestError(code?: string, status?: number, detail?: string): ClientRequestError {
  const error = new Error("Safe Online Exam request failed") as ClientRequestError;
  error.code = code;
  error.status = status;
  error.detail = detail;
  error.userFacing = true;
  return error;
}

export function apiErrorDetail(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const normalized = value.replace(/\s+/gu, " ").trim().slice(0, 500);
  return normalized && !/^internal server error$/iu.test(normalized) ? normalized : undefined;
}

function localizePasswordDetail(code: string | undefined, detail?: string): string | undefined {
  if (!detail) return detail;
  const locale = getLocale();
  if (locale === "en") return detail;
  if (code === "SEB_PASSWORD_REUSE" && detail === translate("en", "password.serverReuse")) {
    return t("password.serverReuse");
  }
  if (code === "SEB_PASSWORD_POLICY_VIOLATION" || code === "SEB_QUIT_PASSWORD_WEAK") {
    const violations: SebPasswordPolicyViolation[] = ["too-short", "too-long", "control-character", "predictable"];
    for (const purpose of ["start", "exit"] as const) {
      for (const violation of violations) {
        if (detail === sebPasswordPolicyMessage(purpose, violation)) {
          return sebPasswordPolicyMessage(purpose, violation, locale);
        }
      }
    }
  }
  return detail;
}

function safeErrorMessage(
  code: string | undefined,
  status: number | undefined,
  fallback: string,
  detail?: string
): string {
  detail = localizePasswordDetail(code, detail);
  switch (code) {
    case "CANVAS_AUTHORIZATION_REQUIRED":
      return t("api.canvasAuthorizationRequired");
    case "CANVAS_PERMISSION_DENIED":
      return t("api.canvasPermissionDenied");
    case "CANVAS_SESSION_AUTHORIZATION_REQUIRED":
      return t("api.canvasSessionExpired");
    case "CANVAS_SESSION_READINESS_FAILED":
      return t("api.canvasReadinessFailed");
    case "ASSESSMENT_NOT_AVAILABLE":
      return t("api.assessmentUnavailable");
    case "CANVAS_AVAILABILITY_UNVERIFIED":
      return t("api.canvasAvailabilityUnverified");
    case "INVALID_SEB_CONFIG_PROOF":
    case "SEB_CONFIGURATION_UNAVAILABLE":
      return t("api.configUnavailable");
    case "ASSESSMENT_NOT_FOUND":
    case "ASSESSMENT_SETTING_NOT_FOUND":
      return t("api.assessmentMissing");
    case "SEB_NOT_ENABLED":
      return t("api.sebNotEnabled");
    case "INVALID_SEB_URL_POLICY":
    case "INVALID_SEB_DOMAIN_POLICY":
    case "INVALID_SEB_TOOL_SELECTION":
      return detail || t("api.invalidWebsitePolicy");
    case "INVALID_SEB_TOOL_POLICY":
      return detail || t("api.invalidToolPolicy");
    case "SEB_PASSWORD_POLICY_VIOLATION":
      return detail || t("api.passwordPolicyViolation");
    case "SEB_PASSWORD_REUSE":
      return detail || t("instructor.startAndExitPasswordsMustBeDifferent");
    case "SEB_QUIT_PASSWORD_REQUIRED":
      return t("api.exitPasswordRequired");
    case "SEB_QUIT_PASSWORD_WEAK":
      return detail || t("api.exitPasswordWeak");
    case "COURSE_TOOL_LIMIT":
      return detail || t("api.courseToolLimit");
    case "COURSE_TOOL_COPY_LIMIT":
      return t("api.courseCopyLimit");
    case "COURSE_TOOL_COPY_TARGETS_REQUIRED":
      return t("api.courseCopyTargetsRequired");
    case "COURSE_TOOL_COPY_SOURCE_SELECTED":
      return t("api.courseCopySourceSelected");
    case "COURSE_TOOL_COPY_TARGET_DENIED":
      return t("api.courseCopyTargetDenied");
    case "COURSE_TOOL_COPY_NOT_ALLOWED":
      return t("api.courseCopyNotAllowed");
    case "COURSE_TOOL_NOT_FOUND":
      return t("api.courseToolMissing");
    case "COURSE_RESET_IN_PROGRESS":
      return t("api.courseResetInProgress");
    case "COURSE_UPDATE_IN_PROGRESS":
    case "ASSESSMENT_UPDATE_IN_PROGRESS":
      return detail || t("api.courseUpdateInProgress");
    case "COURSE_UPDATE_VERIFY_REQUIRED":
      return detail || t("api.courseUpdateVerifyRequired");
    case "ADMIN_COURSE_RESET_CONFIRMATION_REQUIRED":
      return t("api.courseResetConfirmationRequired");
    case "ADMIN_COURSE_RESET_CANVAS_FAILED":
      return detail || t("api.courseResetCanvasFailed");
    case "ADMIN_COURSE_RESET_ASSESSMENT_BUSY":
      return detail || t("api.courseResetAssessmentBusy");
    case "ADMIN_COURSE_RESET_VERIFY_REQUIRED":
      return detail || t("api.courseResetVerifyRequired");
    case "NETWORK_ERROR":
      return t("api.networkError");
    default:
      break;
  }
  if (detail && status === undefined) {
    return detail;
  }
  if (
    status === 403 &&
    !code &&
    detail &&
    (detail === translate("en", "server.seb.invalidLaunch") ||
      detail === translate("es", "server.seb.invalidLaunch"))
  ) {
    return t("server.seb.invalidLaunch");
  }
  if (status === 401 || status === 403) {
    return t("api.unauthorized");
  }
  if (status === 404) {
    return t("api.notFound");
  }
  if (detail && status && status >= 400 && status < 500) {
    return detail;
  }
  if (status === 409 || status === 422) {
    return t("api.conflict");
  }
  if (status === 429) {
    return t("api.tooManyRequests");
  }
  if (status && status >= 500) {
    return t("api.serverError");
  }
  return formatMessage("api.fallback", { message: fallback.replace(/\.$/u, "") });
}

export function onboardingRecovery(value: unknown, audience: "instructor" | "student"): OnboardingRecovery | null {
  const candidate = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const code =
    typeof candidate.code === "string"
      ? candidate.code
      : typeof candidate.error_code === "string"
        ? candidate.error_code
        : "";
  const authUrl = typeof candidate.authUrl === "string" ? candidate.authUrl : "";
  if (candidate.requiresAuth === true || code === "CANVAS_AUTHORIZATION_REQUIRED") {
    return {
      message: t("api.recoveryReconnectCourse"),
      actionLabel: t("seb.reconnectCanvas"),
      actionUrl: authUrl || "/api/oauth2reauthorize"
    };
  }
  if (code === "CANVAS_PERMISSION_DENIED") {
    return {
      message: t("api.recoveryPermissionDenied"),
      actionLabel: t("api.openSetupGuide"),
      actionUrl: "/setup/guide"
    };
  }
  if (code === "CANVAS_SESSION_AUTHORIZATION_REQUIRED") {
    return audience === "student"
      ? {
          message: t("api.recoveryRenewStudent"),
          actionLabel: t("seb.reconnectCanvas"),
          actionUrl: "/api/student-session-authorize"
        }
      : null;
  }
  if (code === "CANVAS_SESSION_READINESS_FAILED") {
    return {
      message: t("api.recoveryReadinessFailed")
    };
  }
  if (code === "ASSESSMENT_NOT_AVAILABLE") {
    return {
      message: t("api.assessmentUnavailable")
    };
  }
  if (code === "CANVAS_AVAILABILITY_UNVERIFIED") {
    return { message: t("api.recoveryAvailabilityUnverified") };
  }
  if (code === "INVALID_SEB_CONFIG_PROOF" || code === "SEB_CONFIGURATION_UNAVAILABLE") {
    return {
      message: t("api.configUnavailable")
    };
  }
  return null;
}
