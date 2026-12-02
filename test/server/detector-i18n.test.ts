// @vitest-environment node
import { Script, runInNewContext } from "node:vm";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { transformSync } from "esbuild";
import { afterEach, describe, expect, it, vi } from "vitest";
import { localizeDetectorSource, StaticJsController } from "../../src/server/controllers/static-js.controller.js";
import type { AppConfig } from "../../src/server/config/app-config.js";
import type { Locale } from "../../src/shared/i18n/index.js";

function controller(locale: Locale) {
  return new StaticJsController({
    value: { locale, security: { debugEnabled: true, detectorDiagnosticsEnabled: false } },
    getApplicationBaseUrl: () => "https://tool.example.edu"
  } as AppConfig);
}

// Exercise the actual injected dictionary and helper without executing Canvas navigation.
function translator(source: string) {
  const start = source.indexOf("const DETECTOR_MESSAGES = ");
  const end = source.indexOf("// Diagnostic tracing", start);
  expect(start).toBeGreaterThanOrEqual(0);
  expect(end).toBeGreaterThan(start);
  return runInNewContext(`${source.slice(start, end)}\ndetectorText;`) as (
    key: string,
    fallback: string,
    values?: Record<string, string | number>
  ) => string;
}

describe("Canvas detector localization", () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    ["en", "Start secure assessment", "Preparing your quiz"],
    ["es", "Iniciar evaluación segura", "Preparando tu evaluación"]
  ] as const)("injects the %s detector catalog", async (locale, start, preparing) => {
    vi.stubEnv("NODE_ENV", "test");
    const source = await controller(locale).canvasDetector({} as never);
    expect(() => new Script(source)).not.toThrow();
    expect(source).not.toContain("__SEB_DETECTOR_MESSAGES__");
    expect(source).not.toContain('"admin.title":');
    const t = translator(source);
    expect(t("detector.startExam", "fallback")).toBe(start);
    expect(t("detector.preparingQuiz", "fallback")).toBe(preparing);
    expect(t("detector.missing", "fallback")).toBe("fallback");
    expect(t("constructor", "fallback")).toBe("fallback");
  });

  it("interpolates data without recursively expanding replacement tokens", async () => {
    vi.stubEnv("NODE_ENV", "test");
    const source = await controller("es").canvasDetector({} as never);
    const t = translator(source);
    expect(t("detector.toolsAvailable", "fallback", { count: 2 })).toBe("2 disponibles");
    expect(t("detector.openTool", "fallback", { name: "$& {name}" })).toBe("Abrir $& {name}");
  });

  it("preserves runtime localization after production-style minification", () => {
    const core = readFileSync(join(process.cwd(), "src/server/assets/detector/core.js"), "utf8");
    const start = core.indexOf("const DETECTOR_MESSAGES = ");
    const end = core.indexOf("// Diagnostic tracing", start);
    const probe = `${core.slice(start, end)}
 globalThis.detectorProbe = detectorText;`;
    const minified = transformSync(probe, { minify: true, format: "iife", target: "es2020" }).code;
    expect(minified).toContain("__SEB_DETECTOR_MESSAGES__");
    const context: Record<string, unknown> = {};
    runInNewContext(localizeDetectorSource(minified, "es"), context);
    const t = context.detectorProbe as (key: string, fallback: string) => string;
    expect(t("detector.startExam", "fallback")).toBe("Iniciar evaluación segura");
    expect(t("detector.unknown", "fallback")).toBe("fallback");
  });

  it("retains original fallback strings when raw fragments are used without server injection", () => {
    const core = readFileSync(join(process.cwd(), "src/server/assets/detector/core.js"), "utf8");
    const t = translator(core);
    expect(t("detector.startExam", "Iniciar evaluación segura")).toBe("Iniciar evaluación segura");
    expect(t("detector.preparingQuiz", "Preparing your quiz")).toBe("Preparing your quiz");
  });

  it("uses the institutional locale when no AppConfig is supplied", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("APP_DEFAULT_LOCALE", "es-EC");
    const source = await new StaticJsController().canvasDetector({
      protocol: "https",
      hostname: "tool.example.edu",
      header: () => undefined,
      socket: { localPort: 443 }
    } as never);
    expect(translator(source)("detector.resumeExam", "fallback")).toBe("Continuar evaluación segura");
  });
});
