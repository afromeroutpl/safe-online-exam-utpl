import { afterEach, describe, expect, it } from "vitest";
import { clientRequestError, errorMessage } from "../../src/client/lib/api.js";
import { translate, type Locale } from "../../src/shared/i18n/index.js";

function setLocale(locale: Locale): void {
  const script = document.createElement("script");
  script.type = "application/json";
  script.id = "seb-bootstrap";
  script.textContent = JSON.stringify({ locale, view: "seb-session-start", data: {} });
  document.body.append(script);
}

afterEach(() => document.getElementById("seb-bootstrap")?.remove());

describe("session error presentation", () => {
  it.each(["en", "es"] as const)("recognizes the exact launch rejection in %s", (sourceLocale) => {
    setLocale("es");
    const error = clientRequestError(undefined, 403, translate(sourceLocale, "server.seb.invalidLaunch"));
    expect(errorMessage(error, "fallback")).toBe(translate("es", "server.seb.invalidLaunch"));
  });

  it("does not expose unrelated forbidden response details", () => {
    setLocale("es");
    expect(errorMessage(clientRequestError(undefined, 403, "internal detail"), "fallback")).toBe(
      translate("es", "api.unauthorized")
    );
  });
});
