// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as plist from "plist";
import type { Request, Response } from "express";
import { AppConfig, isNativeApplicationPilotCourse, loadConfigFromEnv } from "../../src/server/config/app-config.js";
import { AdminController } from "../../src/server/controllers/admin.controller.js";
import { SebController } from "../../src/server/controllers/seb.controller.js";
import { createInMemoryRepositories, type RepositoryProvider } from "../../src/server/data/repositories.js";
import { createSebConfigGrantActionToken } from "../../src/server/http/action-token.js";
import { DistributedAdmissionService } from "../../src/server/security/distributed-admission.js";
import type { VerifiedCourseLtiPrincipal } from "../../src/server/security/verified-lti-principal.js";
import { NativeApplicationCatalog } from "../../src/server/services/native-application-catalog.js";
import { SebAccessProofService } from "../../src/server/services/seb-access-proof.service.js";
import { SebConfigGrantService } from "../../src/server/services/seb-config-grant.service.js";
import { SebConfigKeyService } from "../../src/server/services/seb-config-key.service.js";
import { SebConfigurationService } from "../../src/server/services/seb-configuration.service.js";
import { SebSessionHandoffService } from "../../src/server/services/seb-session-handoff.service.js";

const toolUrl = "https://tool.example.edu";
const canvasUrl = "https://canvas.example.edu";
const courseId = "101";
const rootAccountId = "7";

beforeEach(() => {
  vi.stubEnv("TOOL_URL", toolUrl);
  vi.stubEnv("CANVAS_DOMAIN", canvasUrl);
  vi.stubEnv("CANVAS_BASE_URL", canvasUrl);
  vi.stubEnv("SEB_QUIT_PASSWORD", "managed-server-exit");
  vi.stubEnv("SEB_CONFIG_ENCRYPTION_ENABLED", "false");
  vi.stubEnv("SEB_NATIVE_APPLICATION_PILOT_COURSE_IDS", courseId);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

function responseDouble() {
  const response = { status: vi.fn(), setHeader: vi.fn(), type: vi.fn(), send: vi.fn(), json: vi.fn() };
  response.status.mockReturnValue(response);
  response.setHeader.mockReturnValue(response);
  response.type.mockReturnValue(response);
  return response;
}

async function fixture(contentId = "classicquiz_501", pilot = true) {
  if (!pilot) vi.stubEnv("SEB_NATIVE_APPLICATION_PILOT_COURSE_IDS", "");
  const config = new AppConfig();
  const provider = { value: createInMemoryRepositories() } as RepositoryProvider;
  const store = provider.value.nativeApplications;
  const catalog = new NativeApplicationCatalog(store);
  await catalog.initializeZoom(rootAccountId, "99");
  await provider.value.adminCourseConnections.save(`${rootAccountId}:${courseId}`, {
    id: `${rootAccountId}:${courseId}`,
    rootAccountId,
    courseId,
    canvasOrigin: canvasUrl,
    name: "Pilot course",
    accountId: rootAccountId,
    connectedByUserId: "99",
    teacherNames: [],
    assessmentCount: 1,
    enabledAssessmentCount: 1,
    issueCount: 0
  });
  const isNewQuiz = contentId.startsWith("newquiz:");
  const quizUrl = `${canvasUrl}/courses/${courseId}/${isNewQuiz ? "assignments/501" : "quizzes/501/take"}`;
  const setting = {
    courseId,
    ...(isNewQuiz ? { contentId, assignmentId: "501" } : { quizId: "501" }),
    sebRequired: true,
    enabled: true,
    accessCode: "ACCESS-CODE",
    externalTools: [],
    urlRules: []
  };
  const assessments = {
    isCourseResetInProgress: vi.fn().mockResolvedValue(false),
    isAssessmentAvailableForLearner: vi.fn().mockResolvedValue(true),
    getAssessmentRecord: vi.fn().mockResolvedValue({ id: contentId, courseId, canvas: {}, seb: {} }),
    getSebSettingForQuiz: vi.fn().mockResolvedValue(setting),
    getContentSebSetting: vi.fn().mockResolvedValue(setting),
    getQuiz: vi.fn().mockResolvedValue({ id: "501", courseId, htmlUrl: quizUrl }),
    getContentItem: vi
      .fn()
      .mockResolvedValue({ id: contentId, courseId, assignmentId: "501", contentType: "NEW_QUIZ", htmlUrl: quizUrl })
  };
  const canvas = {
    getCanvasDomain: () => canvasUrl,
    getAdminCourse: vi.fn().mockResolvedValue({ id: courseId, rootAccountId }),
    hasAccessToken: vi.fn().mockResolvedValue(true),
    hasSessionTokenAccess: vi.fn().mockResolvedValue(true),
    getLearnerAssessmentAvailability: vi
      .fn()
      .mockImplementation(async () => ({ available: true, reason: "available", checkedAt: new Date().toISOString() })),
    getSessionToken: vi.fn().mockResolvedValue(`${quizUrl}?session_token=fresh`)
  };
  const keys = new SebConfigKeyService();
  const handoff = new SebSessionHandoffService(provider, keys);
  const proofs = new SebAccessProofService(provider);
  const admission = new DistributedAdmissionService(provider);
  const grants = new SebConfigGrantService(provider, admission);
  const controller = new SebController(
    config,
    {} as any,
    {} as any,
    assessments as any,
    {} as any,
    new SebConfigurationService(config),
    keys,
    proofs,
    grants,
    admission,
    canvas as any,
    handoff,
    provider
  );
  const principal: VerifiedCourseLtiPrincipal = {
    version: 1,
    issuer: canvasUrl,
    deploymentId: "deployment",
    subject: "learner",
    canvasUserId: "42",
    courseId,
    roles: ["http://purl.imsglobal.org/vocab/lis/v2/membership#Learner"],
    custom: { canvas_course_id: courseId, canvas_root_account_id: rootAccountId },
    authenticatedAt: new Date().toISOString()
  };
  const token = createSebConfigGrantActionToken(config, principal.canvasUserId, courseId, {
    subject: principal.subject,
    deploymentId: principal.deploymentId,
    sessionId: "session-1"
  });
  const request = {
    method: "GET",
    ip: "192.0.2.10",
    socket: { remoteAddress: "192.0.2.10" },
    protocol: "https",
    hostname: "tool.example.edu",
    sessionID: "session-1",
    session: { verifiedLtiPrincipal: principal },
    header: (name: string) =>
      (({ "x-auth-token": token, origin: toolUrl, "sec-fetch-site": "same-origin" }) as Record<string, string>)[name],
    get: (name: string) => (name === "host" ? "tool.example.edu" : undefined)
  } as unknown as Request;
  const issue = async () => {
    const body = await controller.issueConfigGrant(request, courseId, contentId);
    expect(body.success).toBe(true);
    return new URL(String(body.sebLaunchUrl)).searchParams.get("grant")!;
  };
  const download = async (grant: string) => {
    const response = responseDouble();
    await controller.downloadConfig(request, response as unknown as Response, courseId, contentId, grant);
    return response;
  };
  const start = async (buffer: Buffer) => {
    const configKey = keys.computeConfigKey(buffer);
    const startUrl = String((plist.parse(buffer.toString("utf8")) as Record<string, unknown>).startURL);
    const sessionToken = new URL(startUrl).pathname.split("/").pop()!;
    const response = responseDouble();
    await controller.startCanvasSession(request, response as unknown as Response, courseId, contentId, sessionToken, {
      configKeyHash: keys.hashForUrl(startUrl, configKey)
    });
    return { response, configKey, sessionToken, startUrl };
  };
  const prove = (key: string) =>
    controller.createAccessProof(request, courseId, contentId, {
      configKeyHash: keys.hashForUrl(quizUrl, key),
      url: quizUrl
    });
  const release = (proofToken: string) => controller.accessCode(courseId, contentId, proofToken, request);
  return {
    config,
    provider,
    catalog,
    canvas,
    controller,
    principal,
    request,
    keys,
    handoff,
    proofs,
    issue,
    download,
    start,
    prove,
    release,
    contentId,
    quizUrl
  };
}

describe("Native application institutional pilot", () => {
  it("is off by default and rejects nonnumeric pilot identifiers", () => {
    expect(loadConfigFromEnv({}).seb.nativeApplicationPilotCourses).toEqual([]);
    expect(
      loadConfigFromEnv({ SEB_NATIVE_APPLICATION_PILOT_COURSE_IDS: "101, 102,101" }).seb.nativeApplicationPilotCourses
    ).toEqual(["101", "102"]);
    expect(() => loadConfigFromEnv({ SEB_NATIVE_APPLICATION_PILOT_COURSE_IDS: "all,101" })).toThrow(
      "numeric Canvas course IDs"
    );
  });

  it("enables all numeric courses only with the explicit all setting", () => {
    const seb = loadConfigFromEnv({ SEB_NATIVE_APPLICATION_PILOT_COURSE_IDS: "all" }).seb;
    expect(isNativeApplicationPilotCourse(seb, "101")).toBe(true);
    expect(isNativeApplicationPilotCourse(seb, "92698")).toBe(true);
    expect(isNativeApplicationPilotCourse(seb, "invalid")).toBe(false);
    expect(isNativeApplicationPilotCourse(loadConfigFromEnv({}).seb, "101")).toBe(false);
  });

  it("issues a protected launch in all mode", async () => {
    vi.stubEnv("SEB_NATIVE_APPLICATION_PILOT_COURSE_IDS", "all");
    const f = await fixture();
    const downloaded = await f.download(await f.issue());
    expect(downloaded.status).toHaveBeenCalledWith(200);
    await f.catalog.setZoomPolicy(rootAccountId, "99", "blocked");
    const blocked = await f.download(await f.issue());
    expect(blocked.status).toHaveBeenCalledWith(200);
    expect(plist.parse((blocked.send.mock.calls[0][0] as Buffer).toString("utf8"))).toMatchObject({
      allowScreenSharing: false
    });
  });

  it.each(["classicquiz_501", "newquiz:101:501"])("completes the full delegated launch for %s", async (contentId) => {
    const f = await fixture(contentId);
    const grant = await f.issue();
    const downloaded = await f.download(grant);
    expect(downloaded.status).toHaveBeenCalledWith(200);
    const buffer = downloaded.send.mock.calls[0][0] as Buffer;
    const document = plist.parse(buffer.toString("utf8")) as Record<string, any>;
    expect(document.permittedProcesses).toEqual(
      expect.arrayContaining([expect.objectContaining({ executable: "Zoom.exe" })])
    );
    expect((await f.download(grant)).status).toHaveBeenCalledWith(403);
    const started = await f.start(buffer);
    expect(started.response.json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));
    expect((await f.start(buffer)).response.status).toHaveBeenCalledWith(403);
    const proof = await f.prove(started.configKey);
    expect(proof.success).toBe(true);
    const released = await f.release(String(proof.proofToken));
    expect(released).toMatchObject({ success: true, accessCode: "ACCESS-CODE" });
    await expect(f.release(String(proof.proofToken))).rejects.toMatchObject({ status: 403 });
    // Exit remains available after releasing the code even when a policy is changed.
    await f.catalog.setZoomPolicy(rootAccountId, "99", "blocked");
    const publicId = contentId.startsWith("classicquiz_") ? "501" : contentId;
    expect(await f.proofs.getExitGrant(String(released.exitGrant), courseId, publicId)).toBeTruthy();
  });

  it.each(["classicquiz_501", "newquiz:101:501"])(
    "uses teacher optional selection in generated SEB configuration for %s",
    async (contentId) => {
      const f = await fixture(contentId);
      await f.catalog.setZoomPolicy(rootAccountId, "99", "optional");
      await f.catalog.setZoomSelection(rootAccountId, courseId, "", "42", "selected");
      await f.catalog.setZoomSelection(rootAccountId, courseId, contentId, "42", "excluded");
      const restricted = await f.download(await f.issue());
      expect(restricted.status).toHaveBeenCalledWith(200);
      expect(plist.parse((restricted.send.mock.calls[0][0] as Buffer).toString("utf8"))).toMatchObject({
        allowScreenSharing: false
      });
      await f.catalog.setZoomSelection(rootAccountId, courseId, contentId, "42", "inherit");
      const allowed = await f.download(await f.issue());
      expect(allowed.status).toHaveBeenCalledWith(200);
      const buffer = allowed.send.mock.calls[0][0] as Buffer;
      expect(plist.parse(buffer.toString("utf8"))).toMatchObject({ allowScreenSharing: true });
      const started = await f.start(buffer);
      expect(started.response.json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));
      const proof = await f.prove(started.configKey);
      expect(await f.release(String(proof.proofToken))).toMatchObject({ success: true, accessCode: "ACCESS-CODE" });
    }
  );

  it("renders the restrictive configuration when Zoom is blocked", async () => {
    const f = await fixture();
    await f.catalog.setZoomPolicy(rootAccountId, "99", "blocked");
    const response = await f.download(await f.issue());
    expect(response.status).toHaveBeenCalledWith(200);
    const document = plist.parse((response.send.mock.calls[0][0] as Buffer).toString("utf8")) as Record<string, any>;
    expect(document.allowScreenSharing).toBe(false);
    expect(document.createNewDesktop).toBe(true);
    expect(
      (document.permittedProcesses || []).some((process: { executable: string }) => process.executable === "Zoom.exe")
    ).toBe(false);
  });

  it("rejects a changed policy between grant issue and download", async () => {
    const f = await fixture();
    const grant = await f.issue();
    await f.catalog.setZoomPolicy(rootAccountId, "99", "blocked");
    expect((await f.download(grant)).status).toHaveBeenCalledWith(409);
    expect((await f.download(grant)).status).toHaveBeenCalledWith(403);
  });

  it("rejects a changed policy before delegated login or access code release", async () => {
    const f = await fixture();
    const downloaded = await f.download(await f.issue());
    await f.catalog.setZoomPolicy(rootAccountId, "99", "blocked");
    expect((await f.start(downloaded.send.mock.calls[0][0])).response.status).toHaveBeenCalledWith(409);
    expect(f.canvas.getSessionToken).not.toHaveBeenCalled();
    await f.catalog.setZoomPolicy(rootAccountId, "99", "required");
    const next = await f.download(await f.issue());
    const started = await f.start(next.send.mock.calls[0][0]);
    const proof = await f.prove(started.configKey);
    await f.catalog.setZoomPolicy(rootAccountId, "99", "blocked");
    await expect(f.release(String(proof.proofToken))).rejects.toMatchObject({ status: 409 });
  });

  it("does not accept static proof or a missing signed root for a pilot course", async () => {
    const f = await fixture();
    await expect(f.prove("a".repeat(64))).rejects.toMatchObject({ status: 403 });
    expect(f.canvas.getAdminCourse).not.toHaveBeenCalled();
    delete f.principal.custom.canvas_root_account_id;
    await expect(f.issue()).rejects.toMatchObject({ status: 409 });
  });

  it("keeps non-pilot launches on the existing path without an institutional lookup", async () => {
    const f = await fixture("classicquiz_501", false);
    await f.catalog.setZoomPolicy(rootAccountId, "99", "blocked");
    const downloaded = await f.download(await f.issue());
    expect(downloaded.status).toHaveBeenCalledWith(200);
    const document = plist.parse((downloaded.send.mock.calls[0][0] as Buffer).toString("utf8")) as Record<string, any>;
    expect(document.permittedProcesses).toEqual(
      expect.arrayContaining([expect.objectContaining({ executable: "Zoom.exe" })])
    );
    expect(f.canvas.getAdminCourse).not.toHaveBeenCalled();
  });

  it("requires live root administrative permissions to initialize or change Zoom", async () => {
    const provider = { value: createInMemoryRepositories() } as RepositoryProvider;
    const principal = { rootAccountId, canvasUserId: "99" };
    const authorization = { requireAdmin: vi.fn().mockReturnValue(principal) };
    const canvas = {
      getAdminAccount: vi.fn().mockResolvedValue({ id: rootAccountId, rootAccountId, parentAccountId: null }),
      getAdminPermissions: vi.fn().mockResolvedValue({ manage_course_content_edit: false })
    };
    const controller = new AdminController(
      new AppConfig(),
      provider,
      authorization as any,
      canvas as any,
      {} as any,
      {} as any
    );
    const request = {} as Request;
    await expect(controller.initializeNativeApplicationPilot(request)).rejects.toMatchObject({ status: 403 });
    canvas.getAdminPermissions.mockResolvedValue({ manage_course_content_edit: true });
    expect(await controller.initializeNativeApplicationPilot(request)).toMatchObject({ policy: "required" });
    await expect(controller.setNativeApplicationPilotPolicy(request, { policy: "optional" })).rejects.toMatchObject({
      status: 400
    });
    expect(
      await controller.setNativeApplicationPilotPolicy(request, {
        policy: "optional",
        confirmNoActiveAssessments: true
      })
    ).toMatchObject({ policy: "optional" });
    await expect(controller.setNativeApplicationPilotPolicy(request, { policy: "blocked" })).rejects.toMatchObject({
      status: 400
    });
    expect(
      await controller.setNativeApplicationPilotPolicy(request, { policy: "blocked", confirmNoActiveAssessments: true })
    ).toMatchObject({ policy: "blocked" });
    expect(await controller.initializeNativeApplicationPilot(request)).toMatchObject({ policy: "blocked" });
    expect(authorization.requireAdmin).toHaveBeenCalledWith(request, true);
  });
});
