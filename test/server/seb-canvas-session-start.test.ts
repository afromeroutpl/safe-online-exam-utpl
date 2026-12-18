import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppConfig } from "../../src/server/config/app-config.js";
import { SebController } from "../../src/server/controllers/seb.controller.js";
import { createInMemoryRepositories, type RepositoryProvider } from "../../src/server/data/repositories.js";
import { SebConfigKeyService } from "../../src/server/services/seb-config-key.service.js";
import {
  SebSessionHandoffService,
  sebCanvasSessionPath
} from "../../src/server/services/seb-session-handoff.service.js";

const token = "T".repeat(43);
const key = "a".repeat(64);
const content = "newquiz:1:2";
const returnTo = "https://canvas.example.edu/courses/1/assignments/2";
const url = "https://tool.example.edu" + sebCanvasSessionPath("1", content, token);

beforeEach(() => {
  vi.stubEnv("TOOL_URL", "https://tool.example.edu");
  vi.stubEnv("CANVAS_BASE_URL", "https://canvas.example.edu");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const binding = {
  issuer: "https://canvas.example.edu",
  sessionId: "11111111-1111-4111-8111-111111111111",
  credentialHash: "c".repeat(64)
};

async function fixture(withBinding = false) {
  const examSessions = {
    validateGrantBinding: vi.fn().mockResolvedValue({ allowed: true, sessionId: binding.sessionId, resumed: true }),
    activateGrantBinding: vi.fn().mockResolvedValue({ allowed: true, sessionId: binding.sessionId, resumed: true })
  };
  const repositories = createInMemoryRepositories();
  const keys = new SebConfigKeyService();
  const handoff = new SebSessionHandoffService({ value: repositories } as RepositoryProvider, keys);
  await handoff.registerSessionStart(token, {
    canvasUserId: "student-1",
    courseId: "1",
    contentId: content,
    settingsFingerprint: "settings",
    configKey: key,
    returnTo,
    ...(withBinding ? { exclusiveSession: binding } : {})
  });
  const canvas = {
    getLearnerAssessmentAvailability: vi.fn().mockImplementation(async () => ({
      available: true,
      reason: "available",
      checkedAt: new Date().toISOString()
    })),
    getSessionToken: vi.fn().mockResolvedValue(returnTo + "?session_token=fresh")
  };
  const controller = new SebController(
    new AppConfig(),
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    keys,
    {} as any,
    {} as any,
    { consumeRequestIp: async () => true } as any,
    canvas as any,
    handoff,
    undefined,
    examSessions as any
  );
  const coordinator = (controller as any).contentCoordinator;
  vi.spyOn(coordinator, "resolveCurrentConfiguredTarget").mockResolvedValue({
    canonicalContentId: content,
    settingsFingerprint: "settings",
    setting: {}
  });
  vi.spyOn(coordinator, "finalizeCourseScopedGrant").mockImplementation(async (_c, target) => target);
  const request = {
    header: (name: string) => (name === "origin" ? "https://tool.example.edu" : ""),
    ip: "session-start-test"
  };
  const response = () => {
    const r = { status: vi.fn(), json: vi.fn(), send: vi.fn(), setHeader: vi.fn() };
    r.status.mockReturnValue(r);
    return r;
  };
  const hash = keys.hashForUrl(url, key);
  const start = (r = response(), req = request, proof = hash) =>
    controller.startCanvasSession(req as any, r as any, "1", content, token, { configKeyHash: proof }).then(() => r);
  return { handoff, keys, canvas, controller, coordinator, request, response, hash, start, examSessions };
}

describe("deferred Canvas login", () => {
  it("waits through a long password prompt, rechecks availability, then creates a fresh Canvas login exactly once", async () => {
    vi.useFakeTimers();
    const f = await fixture();
    const page = f.response();
    await f.controller.canvasSessionPage(page as any, "1", content, token);
    expect(page.send).toHaveBeenCalledWith(expect.stringContaining("seb-session-start"));
    expect(f.canvas.getSessionToken).not.toHaveBeenCalled();
    vi.advanceTimersByTime(10 * 60_000);
    const result = await f.start();
    expect(result.json).toHaveBeenCalledWith({ success: true, sessionUrl: returnTo + "?session_token=fresh" });
    expect(f.canvas.getLearnerAssessmentAvailability).toHaveBeenCalledWith("1", content, "student-1");
    expect(f.canvas.getSessionToken).toHaveBeenCalledExactlyOnceWith("student-1", returnTo);
    expect(f.canvas.getLearnerAssessmentAvailability.mock.invocationCallOrder[0]).toBeLessThan(
      f.canvas.getSessionToken.mock.invocationCallOrder[0]
    );
    expect(await f.handoff.resolveConfigKey("1", content, "settings", f.keys.hashForUrl(returnTo, key), returnTo)).toBe(
      key
    );
    const replay = await f.start();
    expect(replay.status).toHaveBeenCalledWith(403);
    expect(f.canvas.getSessionToken).toHaveBeenCalledTimes(1);
  });

  it("does not burn a capability for forged proof, another course, another URL, or a cross-origin request", async () => {
    const f = await fixture();
    expect(await f.handoff.consumeSessionStart(token, "other", content, f.hash, url)).toBeNull();
    expect(await f.handoff.consumeSessionStart(token, "1", content, f.hash, url + "/other")).toBeNull();
    expect((await f.start(f.response(), f.request, "b".repeat(64))).status).toHaveBeenCalledWith(403);
    expect(
      (await f.start(f.response(), { ...f.request, header: () => "https://attacker.example" })).status
    ).toHaveBeenCalledWith(403);
    const malformed = f.response();
    await f.controller.startCanvasSession(f.request as any, malformed as any, "1", content, token, null as any);
    expect(malformed.status).toHaveBeenCalledWith(403);
    expect(f.canvas.getSessionToken).not.toHaveBeenCalled();
    expect((await f.start()).json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));
  });

  it("rejects expired startup capabilities and malformed tokens", async () => {
    vi.useFakeTimers();
    const f = await fixture();
    vi.advanceTimersByTime(16 * 60_000);
    expect((await f.start()).status).toHaveBeenCalledWith(403);
    expect(await f.handoff.getSessionStart("bad", "1", content)).toBeNull();
    expect(f.canvas.getSessionToken).not.toHaveBeenCalled();
  });

  it("allows only one of simultaneous starts", async () => {
    const f = await fixture();
    const results = await Promise.all(Array.from({ length: 20 }, () => f.start()));
    expect(results.filter((r) => r.json.mock.calls[0]?.[0]?.success === true)).toHaveLength(1);
    expect(f.canvas.getSessionToken).toHaveBeenCalledTimes(1);
  });

  it("rejects changed settings and newly unavailable quizzes before creating a Canvas login", async () => {
    const changed = await fixture();
    changed.coordinator.resolveCurrentConfiguredTarget.mockResolvedValue(null);
    expect((await changed.start()).status).toHaveBeenCalledWith(409);
    expect(changed.canvas.getSessionToken).not.toHaveBeenCalled();
    const denied = await fixture();
    denied.canvas.getLearnerAssessmentAvailability.mockResolvedValue({ available: false, reason: "closed" });
    expect((await denied.start()).status).toHaveBeenCalledWith(403);
    expect(denied.canvas.getSessionToken).not.toHaveBeenCalled();
  });

  it("revokes registered proof state when Canvas session creation fails", async () => {
    const f = await fixture();
    f.canvas.getSessionToken.mockRejectedValue(new Error("upstream unavailable"));
    expect((await f.start()).status).toHaveBeenCalledWith(503);
    expect(
      await f.handoff.resolveConfigKey("1", content, "settings", f.keys.hashForUrl(returnTo, key), returnTo)
    ).toBeNull();
  });
});

describe("localized session rejection", () => {
  it.each([
    ["en", "This launch could not be verified or has already been used."],
    ["es", "El lanzamiento no pudo verificarse, ha expirado o ya fue utilizado."]
  ])("preserves one-time session consumption in %s", async (locale, message) => {
    vi.stubEnv("APP_DEFAULT_LOCALE", locale);
    const f = await fixture();
    const result = await f.start();
    expect(result.json).toHaveBeenCalledWith({ success: true, sessionUrl: returnTo + "?session_token=fresh" });
    const replay = await f.start();
    expect(replay.status).toHaveBeenCalledWith(403);
    expect(replay.json).toHaveBeenCalledWith({ success: false, message });
    expect(f.canvas.getSessionToken).toHaveBeenCalledTimes(1);
  });
});

describe("exclusive Canvas session handoff", () => {
  beforeEach(() => {
    vi.stubEnv("SEB_SINGLE_EXAM_SESSION_ENABLED", "true");
    vi.stubEnv("SEB_EXAM_IP_POLICY", "STRICT");
  });

  it("validates and activates the bound reservation before requesting a Canvas login", async () => {
    const f = await fixture(true);
    const expectedKey = { canvasIssuer: binding.issuer, canvasUserId: "student-1", courseId: "1", contentId: content };
    expect((await f.start()).json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));
    for (const operation of [f.examSessions.validateGrantBinding, f.examSessions.activateGrantBinding]) {
      expect(operation).toHaveBeenCalledExactlyOnceWith(
        f.request,
        expectedKey,
        binding.credentialHash,
        "STRICT",
        binding.sessionId
      );
    }
    expect(f.examSessions.validateGrantBinding.mock.invocationCallOrder[0]).toBeLessThan(
      f.examSessions.activateGrantBinding.mock.invocationCallOrder[0]
    );
    expect(f.examSessions.activateGrantBinding.mock.invocationCallOrder[0]).toBeLessThan(
      f.canvas.getSessionToken.mock.invocationCallOrder[0]
    );
    expect((await f.start()).status).toHaveBeenCalledWith(403);
    expect(f.canvas.getSessionToken).toHaveBeenCalledTimes(1);
  });

  it.each(["IP_CHANGE", "SESSION_NOT_FOUND", "DUPLICATE_SESSION"])(
    "rejects %s without consuming the handoff",
    async (reason) => {
      const f = await fixture(true);
      f.examSessions.validateGrantBinding.mockResolvedValueOnce({ allowed: false, reason });
      expect((await f.start()).status).toHaveBeenCalledWith(403);
      expect(f.examSessions.activateGrantBinding).not.toHaveBeenCalled();
      expect(f.canvas.getSessionToken).not.toHaveBeenCalled();
      expect(await f.handoff.getSessionStart(token, "1", content)).not.toBeNull();
      expect((await f.start()).json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));
    }
  );

  it("rejects a legacy handoff without an exclusive binding", async () => {
    const f = await fixture();
    expect((await f.start()).status).toHaveBeenCalledWith(403);
    expect(f.canvas.getSessionToken).not.toHaveBeenCalled();
    expect(await f.handoff.getSessionStart(token, "1", content)).not.toBeNull();
  });

  it("revokes proof and refuses Canvas login when activation fails after validation", async () => {
    const f = await fixture(true);
    f.examSessions.activateGrantBinding.mockResolvedValueOnce({ allowed: false, reason: "SESSION_NOT_FOUND" });
    expect((await f.start()).status).toHaveBeenCalledWith(403);
    expect(f.canvas.getSessionToken).not.toHaveBeenCalled();
    expect(
      await f.handoff.resolveConfigKey("1", content, "settings", f.keys.hashForUrl(returnTo, key), returnTo)
    ).toBeNull();
  });

  it("allows only one Canvas login for concurrent requests using the same bound handoff", async () => {
    const f = await fixture(true);
    const results = await Promise.all(Array.from({ length: 20 }, () => f.start()));
    expect(results.filter((r) => r.json.mock.calls[0]?.[0]?.success === true)).toHaveLength(1);
    expect(f.examSessions.activateGrantBinding).toHaveBeenCalledTimes(1);
    expect(f.canvas.getSessionToken).toHaveBeenCalledTimes(1);
  });
});
