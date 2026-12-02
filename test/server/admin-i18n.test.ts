import { afterEach, describe, expect, it, vi } from "vitest";
import {
  normalizedCourseIds,
  normalizedOperationalTermId
} from "../../src/server/controllers/admin-controller-helpers.js";
import { HomeController } from "../../src/server/controllers/home.controller.js";
import { serverMessage } from "../../src/server/http/server-i18n.js";

function homeController(): HomeController {
  return new HomeController({ getRequiredToolUrl: () => "https://tool.example.edu" } as any, {} as any);
}

function rejectedResponse(action: () => unknown): unknown {
  try {
    action();
  } catch (error) {
    return (error as { getResponse: () => unknown }).getResponse();
  }
  throw new Error("Expected an HTTP exception");
}

afterEach(() => vi.unstubAllEnvs());

describe("administration server localization", () => {
  it.each([undefined, "en", "fr"])("preserves original English messages for %s", (locale) => {
    vi.stubEnv("APP_DEFAULT_LOCALE", locale);
    expect(serverMessage("server.admin.selectTerm")).toBe("Select an active Canvas enrollment term");
  });

  it("localizes an error without changing the response contract", () => {
    vi.stubEnv("APP_DEFAULT_LOCALE", "es");
    expect(rejectedResponse(() => normalizedCourseIds({ courseIds: [] }))).toEqual({
      success: false,
      statusCode: 400,
      error_code: "INVALID_ADMIN_COURSE_IDS",
      message: "Proporciona entre 1 y 50 identificadores o URL válidos de cursos de Canvas."
    });
  });

  it("preserves the English validation response", () => {
    vi.stubEnv("APP_DEFAULT_LOCALE", "en");
    expect(rejectedResponse(() => normalizedCourseIds({ courseIds: [] }))).toEqual({
      success: false,
      statusCode: 400,
      error_code: "INVALID_ADMIN_COURSE_IDS",
      message: "Provide between 1 and 50 valid Canvas course IDs or URLs"
    });
  });

  it("does not change valid inputs in Spanish", () => {
    vi.stubEnv("APP_DEFAULT_LOCALE", "es-EC");
    expect(normalizedCourseIds({ courseIds: ["123", "https://canvas.example.edu/courses/123", 456] })).toEqual([
      "123",
      "456"
    ]);
    expect(normalizedOperationalTermId({ termId: "42" })).toBe("42");
  });

  it("localizes the direct login fallback and HTML language", () => {
    vi.stubEnv("APP_DEFAULT_LOCALE", "es");
    const html = homeController().login();
    expect(html).toContain('<html lang="es">');
    expect(html).toContain("<title>Iniciar desde Canvas</title>");
    expect(html).toContain("<h1>Iniciar desde Canvas</h1>");
    expect(html).toContain("enlace LTI configurado");
  });

  it("preserves the original English login fallback", () => {
    vi.stubEnv("APP_DEFAULT_LOCALE", "en");
    expect(homeController().login()).toContain("<h1>Launch from Canvas</h1>");
    expect(homeController().login()).toContain("configured LTI link");
  });

  it("localizes the setup page title without changing bootstrap view", () => {
    vi.stubEnv("APP_DEFAULT_LOCALE", "es");
    const html = homeController().setup();
    expect(html).toContain("<title>Configuración de Safe Online Exam</title>");
    expect(html).toContain('"view":"admin-setup"');
    expect(html).toContain("https://tool.example.edu/lti/config");
  });
});
