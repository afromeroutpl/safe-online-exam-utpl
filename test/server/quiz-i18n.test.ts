import { afterEach, describe, expect, it, vi } from "vitest";
import {
  assertSafePolicyInput,
  canvasAuthorizationRequired,
  copyTargetCourseIds,
  COURSE_TOOL_COPY_TARGET_LIMIT
} from "../../src/server/controllers/quiz-controller-helpers.js";
import { serverMessage } from "../../src/server/http/server-i18n.js";

function rejectedResponse(action: () => unknown): unknown {
  try {
    action();
  } catch (error) {
    return (error as { getResponse: () => unknown }).getResponse();
  }
  throw new Error("Expected an HTTP exception");
}

afterEach(() => vi.unstubAllEnvs());

describe("instructor backend localization", () => {
  it.each([undefined, "en", "fr"])("preserves English for %s", (locale) => {
    vi.stubEnv("APP_DEFAULT_LOCALE", locale);
    expect(rejectedResponse(() => copyTargetCourseIds({}))).toEqual({
      success: false,
      statusCode: 400,
      message: "Choose at least one instructor course.",
      error_code: "COURSE_TOOL_COPY_TARGETS_REQUIRED"
    });
  });

  it("localizes copy validation without changing its contract", () => {
    vi.stubEnv("APP_DEFAULT_LOCALE", "es");
    expect(rejectedResponse(() => copyTargetCourseIds({}))).toEqual({
      success: false,
      statusCode: 400,
      message: "Selecciona al menos un curso en el que seas docente.",
      error_code: "COURSE_TOOL_COPY_TARGETS_REQUIRED"
    });
  });

  it("interpolates the existing limit without changing its status or code", () => {
    vi.stubEnv("APP_DEFAULT_LOCALE", "es");
    const courseIds = Array.from({ length: COURSE_TOOL_COPY_TARGET_LIMIT + 1 }, (_, i) => String(i));
    expect(rejectedResponse(() => copyTargetCourseIds({ courseIds }))).toEqual({
      success: false,
      statusCode: 409,
      message: `Copia una herramienta de evaluación a un máximo de ${COURSE_TOOL_COPY_TARGET_LIMIT} cursos a la vez.`,
      error_code: "COURSE_TOOL_COPY_LIMIT"
    });
  });

  it("preserves valid course selections and rejects wildcard domains", () => {
    vi.stubEnv("APP_DEFAULT_LOCALE", "es-EC");
    expect(copyTargetCourseIds({ courseIds: [" 123 ", "456"] })).toEqual(["123", "456"]);
    expect(rejectedResponse(() => assertSafePolicyInput({ ssoDomains: ["*.example.edu"] }))).toEqual({
      success: false,
      statusCode: 400,
      message: "Las reglas de dominios de SEB deben utilizar nombres de host concretos, sin comodines",
      error_code: "INVALID_SEB_DOMAIN_POLICY"
    });
  });

  it("preserves the authorization recovery URL in both locales", () => {
    vi.stubEnv("APP_DEFAULT_LOCALE", "en");
    const original = canvasAuthorizationRequired("123", "456");
    vi.stubEnv("APP_DEFAULT_LOCALE", "es");
    expect(canvasAuthorizationRequired("123", "456")).toEqual({
      ...original,
      message: "Canvas rechazó la autorización guardada. Autoriza nuevamente el acceso a Canvas para continuar."
    });
  });

  it("localizes successful assessment operations", () => {
    vi.stubEnv("APP_DEFAULT_LOCALE", "es");
    expect(serverMessage("server.quiz.enabledReady")).toBe("Safe Online Exam está habilitado y listo.");
    expect(serverMessage("server.quiz.disabled")).toBe("Safe Online Exam deshabilitado.");
  });
});
