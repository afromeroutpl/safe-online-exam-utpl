import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { SebLaunchingPage } from "../../src/client/features/seb/launch.js";
import { StudentDashboard } from "../../src/client/features/student/index.js";
import { apiMessage, clientRequestError, errorMessage, onboardingRecovery } from "../../src/client/lib/api.js";
import { formatMessage } from "../../src/client/lib/i18n-format.js";
import { sebPasswordPolicyMessage, sebPasswordPolicyViolation } from "../../src/shared/seb-password-policy.js";

function setLocale(locale: string): void {
  const element = document.createElement("script");
  element.id = "seb-bootstrap";
  element.type = "application/json";
  element.textContent = JSON.stringify({ view: "student", locale, data: {} });
  document.body.appendChild(element);
}

function launchData(purpose = "assessment") {
  const sebLaunchUrl = `${window.location.origin}/seb/config/123/456.seb?grant=test-token`.replace(/^http/u, "seb");
  return { sebLaunchUrl, launchPurpose: purpose, launchMode: "download", browserReturnUrl: "/courses/123" };
}

afterEach(() => {
  document.getElementById("seb-bootstrap")?.remove();
});

describe("Student and SEB localization", () => {
  it("renders the Spanish student empty state without translating course data", () => {
    setLocale("es-EC");
    const html = renderToStaticMarkup(
      createElement(StudentDashboard, { data: { courseName: "Course name", quizzes: [] } })
    );
    expect(html).toContain("Course name");
    expect(html).toContain("No hay evaluaciones disponibles");
    expect(html).toContain("Comprobación del equipo");
  });

  it("localizes download instructions and retains the authorized relaunch route", () => {
    setLocale("es");
    const html = renderToStaticMarkup(createElement(SebLaunchingPage, { data: launchData() }));
    expect(html).toContain("Abre tu evaluación segura");
    expect(html).toContain("contraseña de inicio proporcionada por tu docente");
    expect(html).toContain('href="/seb/relaunch/123/456"');
  });

  it("retains English download instructions when the locale is absent", () => {
    const html = renderToStaticMarkup(createElement(SebLaunchingPage, { data: launchData() }));
    expect(html).toContain("Open your secure assessment");
    expect(html).toContain("Download configuration again");
    expect(html).toContain('href="/seb/relaunch/123/456"');
  });

  it("keeps setup-check launches in protocol mode", () => {
    setLocale("es");
    const html = renderToStaticMarkup(createElement(SebLaunchingPage, { data: launchData("setup-check") }));
    expect(html).toContain("Abriendo Safe Exam Browser");
    expect(html).not.toContain("Volver a descargar configuración");
  });

  it("does not offer a download for a configuration on another origin", () => {
    setLocale("es");
    const data = {
      ...launchData(),
      sebLaunchUrl: "sebs://external.example.invalid/seb/config/123/456.seb?grant=test-token"
    };
    const html = renderToStaticMarkup(createElement(SebLaunchingPage, { data }));
    expect(html).toContain("No fue posible preparar la descarga.");
    expect(html).not.toContain('href="/seb/relaunch/123/456"');
  });

  it("formats recovery messages and preserves inserted text literally", () => {
    setLocale("es");
    expect(formatMessage("seb.secondsRemaining", { seconds: 2 })).toBe("Quedan 2 s");
    expect(formatMessage("seb.sessionStartRecovery", { error: "$& {nextStep}" })).toContain("$& {nextStep}");
  });
});

describe("Localized API messages and password policy", () => {
  it("preserves the default English network error", () => {
    expect(errorMessage(clientRequestError("NETWORK_ERROR", 0), "Request failed.")).toBe(
      "We could not reach the Safe Online Exam service. Check your connection and try again."
    );
  });

  it("uses Spanish for known error codes without changing their values", () => {
    setLocale("es");
    const error = clientRequestError("NETWORK_ERROR", 0);
    expect(errorMessage(error, "Request failed.")).toBe(
      "No se pudo acceder al servicio Safe Online Exam. Verifica tu conexión e inténtalo nuevamente."
    );
    expect(error.code).toBe("NETWORK_ERROR");
  });

  it("preserves the student reconnection route and audience restrictions", () => {
    setLocale("es");
    const value = { error_code: "CANVAS_SESSION_AUTHORIZATION_REQUIRED" };
    expect(onboardingRecovery(value, "student")).toMatchObject({
      actionUrl: "/api/student-session-authorize",
      actionLabel: "Reconectar Canvas"
    });
    expect(onboardingRecovery(value, "instructor")).toBeNull();
  });

  it("preserves unknown server-provided details", () => {
    setLocale("es");
    const detail = "Custom validation detail";
    expect(apiMessage({ error_code: "INVALID_SEB_TOOL_POLICY", message: detail }, "Fallback")).toBe(detail);
  });

  it("translates only recognized password-policy details", () => {
    setLocale("es");
    expect(
      apiMessage(
        { error_code: "SEB_PASSWORD_POLICY_VIOLATION", message: "Start password must be at least 8 characters." },
        "Fallback"
      )
    ).toBe("La contraseña de inicio debe tener al menos 8 caracteres.");
    expect(
      apiMessage({ error_code: "SEB_PASSWORD_POLICY_VIOLATION", message: "Custom validation detail" }, "Fallback")
    ).toBe("Custom validation detail");
  });

  it("keeps password strength checks and original English messages", () => {
    expect(sebPasswordPolicyViolation("short")).toBe("too-short");
    expect(sebPasswordPolicyMessage("start", "too-short")).toBe("Start password must be at least 8 characters.");
    expect(sebPasswordPolicyMessage("exit", "too-long", "es")).toBe(
      "La contraseña de salida debe tener como máximo 128 caracteres."
    );
  });

  it("localizes the fallback without exposing server failures", () => {
    setLocale("es");
    expect(errorMessage(clientRequestError(undefined, 500), "Sensitive technical fallback")).toBe(
      "El servicio Safe Online Exam no pudo completar la solicitud. Inténtalo nuevamente en unos momentos; si el problema persiste, contacta a tu administrador."
    );
    expect(errorMessage(undefined, "No se pudo continuar.")).toBe(
      "No se pudo continuar. Verifica tu conexión e inténtalo nuevamente."
    );
  });
});
