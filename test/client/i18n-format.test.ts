import { afterEach, describe, expect, it } from "vitest";
import { formatMessage } from "../../src/client/lib/i18n-format.js";
import { en } from "../../src/shared/i18n/locales/en.js";
import { es } from "../../src/shared/i18n/locales/es.js";

function setLocale(locale: "en" | "es"): void {
  const element = document.createElement("script");
  element.id = "seb-bootstrap";
  element.type = "application/json";
  element.textContent = JSON.stringify({ view: "admin", locale, data: {} });
  document.body.appendChild(element);
}

afterEach(() => {
  document.getElementById("seb-bootstrap")?.remove();
});

describe("Localized administrator messages", () => {
  it("interpolates Spanish singular and plural messages", () => {
    setLocale("es");
    expect(formatMessage("admin.assignedCourseOne", { count: 1 })).toBe("Asignada a 1 curso");
    expect(formatMessage("admin.assignedCourseMany", { count: 3 })).toBe("Asignada a 3 cursos");
  });

  it("preserves English as an available locale", () => {
    setLocale("en");
    expect(formatMessage("admin.assignedCourseMany", { count: 3 })).toBe("Assigned to 3 courses");
  });

  it("preserves names literally without expanding inserted placeholders", () => {
    setLocale("es");
    expect(formatMessage("admin.resetCourseQuestion", { name: "$& {id}" })).toBe("¿Restablecer $& {id}?");
  });

  it("keeps zero counts", () => {
    setLocale("es");
    expect(formatMessage("admin.toolCountMany", { count: 0 })).toBe("0 herramientas");
  });

  it("preserves unknown placeholders rather than rendering undefined", () => {
    setLocale("es");
    expect(formatMessage("admin.courseId", {})).toBe("Curso {id}");
  });

  it("keeps interpolation placeholders synchronized across catalogs", () => {
    const placeholders = (value: string) =>
      [...value.matchAll(/\{([A-Za-z][A-Za-z0-9]*)\}/gu)].map((match) => match[1]).sort();
    for (const key of Object.keys(en) as Array<keyof typeof en>) {
      expect(placeholders(es[key])).toEqual(placeholders(en[key]));
    }
  });
});
