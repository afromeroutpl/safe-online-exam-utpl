import { afterEach, describe, expect, it, vi } from "vitest";
import { describeLtiLaunchFailure, renderCanvasContentError } from "../../src/server/controllers/lti-controller-helpers.js";
import { serverMessage } from "../../src/server/http/server-i18n.js";

afterEach(() => vi.unstubAllEnvs());

describe("launch message localization", () => {
  it.each([undefined, "en", "fr"])("preserves English for %s", (locale) => {
    vi.stubEnv("APP_DEFAULT_LOCALE", locale);
    expect(serverMessage("server.seb.invalidLaunch")).toBe("This launch could not be verified or has already been used.");
  });

  it("localizes LTI presentation without changing the diagnostic reason", () => {
    vi.stubEnv("APP_DEFAULT_LOCALE", "es");
    const failure = describeLtiLaunchFailure(new Error("LTI launch browser binding does not match the initiating login"));
    expect(failure.logMessage).toBe("browser transaction cookie was absent or did not match");
    expect(failure.title).toBe("Cookie de lanzamiento de Canvas bloqueada");
    expect(failure.html).toContain("<h1>Cookie de lanzamiento de Canvas bloqueada</h1>");
  });

  it("escapes dynamic course identifiers in translated fallback HTML", () => {
    vi.stubEnv("APP_DEFAULT_LOCALE", "es");
    const html = renderCanvasContentError("<script>", { status: 403 });
    expect(html).toContain('<html lang="es">');
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>");
    expect(html).toContain("403");
  });
});
