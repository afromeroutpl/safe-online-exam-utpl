import { afterEach, describe, expect, it } from "vitest";

import { readBootstrap } from "../../src/client/lib/bootstrap.js";

function setBootstrap(payload: unknown): void {
  const element = document.createElement("script");

  element.id = "seb-bootstrap";
  element.type = "application/json";
  element.textContent = JSON.stringify(payload);

  document.body.appendChild(element);
}

afterEach(() => {
  document.getElementById("seb-bootstrap")?.remove();
});

describe("Localized frontend bootstrap", () => {
  it("reads the Spanish locale", () => {
    setBootstrap({
      view: "admin",
      locale: "es",
      data: {}
    });

    expect(readBootstrap().locale).toBe("es");
  });

  it("supports existing bootstrap payloads", () => {
    setBootstrap({
      view: "teacher",
      data: {}
    });

    expect(readBootstrap().locale).toBe("en");
  });

  it("normalizes regional locales", () => {
    setBootstrap({
      view: "student",
      locale: "es-EC",
      data: {}
    });

    expect(readBootstrap().locale).toBe("es");
  });

  it("defaults to English without bootstrap data", () => {
    expect(readBootstrap().locale).toBe("en");
  });

  it("preserves the original view and data", () => {
    setBootstrap({
      view: "admin",
      locale: "es",
      data: { courseId: "123" }
    });

    expect(readBootstrap()).toEqual({
      view: "admin",
      locale: "es",
      data: { courseId: "123" }
    });
  });

  it("handles malformed JSON", () => {
    const element = document.createElement("script");

    element.id = "seb-bootstrap";
    element.type = "application/json";
    element.textContent = "{invalid";

    document.body.appendChild(element);

    expect(readBootstrap().locale).toBe("en");
  });
});
