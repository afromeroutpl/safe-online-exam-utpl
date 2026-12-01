import { afterEach, describe, expect, it, vi } from "vitest";

import { renderAppShell, renderFallbackHtml } from "../../src/server/http/app-shell.js";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Localized application shell", () => {
  it("renders Spanish HTML and bootstrap data", () => {
    vi.stubEnv("APP_DEFAULT_LOCALE", "es");

    const html = renderAppShell({
      title: "Safe Online Exam",
      view: "admin",
      initialData: {}
    });

    expect(html).toContain('<html lang="es">');
    expect(html).toContain('"locale":"es"');

    expect(html).toContain('aria-label="Cargando Safe Online Exam"');
  });

  it("preserves English when configured", () => {
    vi.stubEnv("APP_DEFAULT_LOCALE", "en");

    const html = renderAppShell({
      title: "Safe Online Exam",
      view: "teacher"
    });

    expect(html).toContain('<html lang="en">');
    expect(html).toContain('"locale":"en"');
  });

  it("localizes fallback documents", () => {
    vi.stubEnv("APP_DEFAULT_LOCALE", "es");

    const html = renderFallbackHtml("Safe Online Exam", "<p>Test</p>");

    expect(html).toContain('<html lang="es">');
  });
});
