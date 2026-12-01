import { describe, expect, it } from "vitest";

import { createTranslator, resolveLocale, translate } from "../../src/shared/i18n/index.js";

import { en } from "../../src/shared/i18n/locales/en.js";
import { es } from "../../src/shared/i18n/locales/es.js";

describe("Internationalization", () => {
  it.each([
    ["es", "es"],
    ["es-EC", "es"],
    ["es_ES", "es"],
    [" ES ", "es"],
    ["en", "en"],
    ["en-US", "en"],
    ["fr", "en"],
    ["", "en"],
    [undefined, "en"],
    [null, "en"]
  ])("resolves locale %s to %s", (input, expected) => {
    expect(resolveLocale(input)).toBe(expected);
  });

  it("translates English messages", () => {
    expect(translate("en", "common.save")).toBe("Save");
  });

  it("translates Spanish messages", () => {
    expect(translate("es", "common.save")).toBe("Guardar");
  });

  it("creates a translator for the selected locale", () => {
    const t = createTranslator("es");

    expect(t("admin.configuredCourses")).toBe("Cursos configurados");
  });

  it("keeps both translation catalogs synchronized", () => {
    expect(Object.keys(es).sort()).toEqual(Object.keys(en).sort());
  });

  it("does not contain empty translations", () => {
    for (const catalog of [en, es]) {
      for (const value of Object.values(catalog)) {
        expect(value.trim().length).toBeGreaterThan(0);
      }
    }
  });
});
