import { describe, expect, it } from "vitest";

import { loadConfigFromEnv, resolveAppLocale } from "../../src/server/config/app-config.js";

describe("Application locale", () => {
  it("defaults to English", () => {
    expect(resolveAppLocale({})).toBe("en");
  });

  it("supports Spanish", () => {
    expect(resolveAppLocale({ APP_DEFAULT_LOCALE: "es" })).toBe("es");
  });

  it("normalizes regional Spanish locales", () => {
    expect(resolveAppLocale({ APP_DEFAULT_LOCALE: "es-EC" })).toBe("es");
  });

  it("falls back for unsupported languages", () => {
    expect(resolveAppLocale({ APP_DEFAULT_LOCALE: "fr" })).toBe("en");
  });

  it("includes the locale in application configuration", () => {
    const config = loadConfigFromEnv({
      APP_ENV: "test",
      APP_DEFAULT_LOCALE: "es"
    });

    expect(config.locale).toBe("es");
  });
});
