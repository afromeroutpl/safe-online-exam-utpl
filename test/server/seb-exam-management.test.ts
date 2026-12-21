// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { SebExamManagementController } from "../../src/server/controllers/seb-exam-management.controller.js";
import { AdminAuthorizationService } from "../../src/server/services/admin-authorization.service.js";
import { AssessmentAuthorizationService } from "../../src/server/services/assessment-authorization.service.js";
import { createActionToken, createAdminActionToken } from "../../src/server/http/action-token.js";

const course = "101";
const content = "classicquiz_202";
const sessionId = "00000000-0000-4000-8000-000000000001";
const issuer = "https://canvas.example.edu";
const body = { eventId: "12", expectedAuthorizedIp: "192.0.2.1", reason: "Identity verified", identityVerified: true };

function setup() {
  const flags = { enabled: true, adminManagementEnabled: true, instructorManagementEnabled: true };
  const config = {
    getRequiredToolUrl: () => "https://tool.example.edu",
    value: { security: { sessionSecret: "test-session-secret" }, seb: { examSession: flags } }
  } as any;
  const assessments = {
    getAssessmentRecord: vi.fn().mockResolvedValue({
      id: content,
      courseId: course,
      contentType: "CLASSIC_QUIZ",
      canvas: { id: "202", quizId: "202" }
    })
  };
  const canvas = {
    getAdminCourse: vi.fn().mockResolvedValue({ id: course, accountId: "7", rootAccountId: "7" }),
    getAdminPermissions: vi.fn().mockResolvedValue({ manage_course_content_edit: true })
  };
  const database = { query: vi.fn().mockResolvedValue({ rows: [] }) };
  const sessions = {
    authorizeIpChange: vi.fn().mockResolvedValue("AUTHORIZED"),
    release: vi.fn().mockResolvedValue(true)
  };
  const controller = new SebExamManagementController(
    config,
    database as any,
    new AdminAuthorizationService(config, canvas as any),
    new AssessmentAuthorizationService(config, assessments as any),
    assessments as any,
    sessions as any
  );
  const response = { setHeader: vi.fn() } as any;
  function request(role = "Instructor", token = true, courseId = course, origin = "https://tool.example.edu") {
    const admin = role === "Administrator";
    const principal = {
      version: 1,
      issuer,
      deploymentId: "deployment-1",
      subject: "subject-1",
      canvasUserId: "42",
      courseId: admin ? "" : courseId,
      roles: [
        admin
          ? "http://purl.imsglobal.org/vocab/lis/v2/institution/person#Administrator"
          : `http://purl.imsglobal.org/vocab/lis/v2/membership#${role}`
      ],
      custom: {},
      authenticatedAt: new Date().toISOString(),
      ...(admin ? { contextType: "account", accountId: "7", rootAccountId: "7", isRootAccountAdmin: true } : {})
    };
    const context = { subject: principal.subject, deploymentId: principal.deploymentId, sessionId: "browser-session" };
    const auth = token
      ? admin
        ? createAdminActionToken(config, "42", "7", context)
        : createActionToken(config, "42", courseId, context)
      : undefined;
    return {
      sessionID: context.sessionId,
      session: { verifiedLtiPrincipal: principal },
      header: (name: string) => (name === "origin" ? origin : name === "x-auth-token" ? auth : undefined)
    } as any;
  }
  return { flags, assessments, canvas, database, sessions, controller, response, request };
}

describe("exclusive exam management authorization", () => {
  it.each(["Administrator", "Instructor"])("allows scoped reads for %s", async (role) => {
    const s = setup();
    await expect(s.controller.list(s.request(role), s.response, course, content, "42")).resolves.toEqual({
      sessions: [],
      nextCursor: null
    });
    expect(s.database.query).toHaveBeenCalledWith(
      expect.stringContaining("canvas_issuer=$1 AND course_id=$2 AND content_id=$3"),
      [issuer, course, content, "42", null]
    );
  });
  it("rejects missing verified session", async () => {
    const s = setup();
    await expect(s.controller.list({ session: {} } as any, s.response, course, content)).rejects.toMatchObject({
      status: 401
    });
    expect(s.database.query).not.toHaveBeenCalled();
  });
  it.each(["Learner", "Instructor"])("rejects unauthorized course access for %s", async (role) => {
    const s = setup();
    await expect(s.controller.list(s.request(role, true, "999"), s.response, course, content)).rejects.toMatchObject({
      status: 403
    });
    expect(s.database.query).not.toHaveBeenCalled();
  });
  it("rejects administrator from another root account", async () => {
    const s = setup();
    s.canvas.getAdminCourse.mockResolvedValue({ id: course, accountId: "9", rootAccountId: "9" });
    await expect(s.controller.list(s.request("Administrator"), s.response, course, content)).rejects.toMatchObject({
      status: 403
    });
    expect(s.database.query).not.toHaveBeenCalled();
  });
  it.each(["Administrator", "Instructor"])("rejects disabled management for %s", async (role) => {
    const s = setup();
    s.flags[role === "Administrator" ? "adminManagementEnabled" : "instructorManagementEnabled"] = false;
    await expect(s.controller.list(s.request(role), s.response, course, content)).rejects.toMatchObject({
      status: 403
    });
    expect(s.database.query).not.toHaveBeenCalled();
  });
  it.each(["Administrator", "Instructor"])("rejects mutation without token for %s", async (role) => {
    const s = setup();
    await expect(
      s.controller.authorize(s.request(role, false), s.response, course, content, sessionId, body)
    ).rejects.toMatchObject({ status: 403 });
    expect(s.database.query).not.toHaveBeenCalled();
    expect(s.sessions.authorizeIpChange).not.toHaveBeenCalled();
  });
  it.each(["Administrator", "Instructor"])("rejects cross-origin mutation for %s", async (role) => {
    const s = setup();
    await expect(
      s.controller.authorize(
        s.request(role, true, course, "https://other.example.edu"),
        s.response,
        course,
        content,
        sessionId,
        body
      )
    ).rejects.toMatchObject({ status: 403 });
    expect(s.database.query).not.toHaveBeenCalled();
  });
  it.each([{ reason: " " }, { identityVerified: false }, { eventId: "invalid" }, { expectedAuthorizedIp: "invalid" }])(
    "rejects invalid authorization body %j",
    async (override) => {
      const s = setup();
      await expect(
        s.controller.authorize(s.request(), s.response, course, content, sessionId, { ...body, ...override })
      ).rejects.toMatchObject({ status: 400 });
      expect(s.database.query).not.toHaveBeenCalled();
    }
  );
  it("rejects missing eligible event without mutating", async () => {
    const s = setup();
    await expect(
      s.controller.authorize(s.request(), s.response, course, content, sessionId, body)
    ).rejects.toMatchObject({ status: 404 });
    expect(s.database.query).toHaveBeenCalledWith(expect.stringContaining("e.exam_session_id=s.id"), [
      issuer,
      course,
      content,
      sessionId,
      "12"
    ]);
    expect(s.sessions.authorizeIpChange).not.toHaveBeenCalled();
  });
  it.each(["Administrator", "Instructor"])(
    "binds authorization to verified actor and stored event for %s",
    async (role) => {
      const s = setup();
      s.database.query.mockResolvedValue({ rows: [{ canvas_user_id: "55", ip_address: "198.51.100.2" }] });
      await expect(
        s.controller.authorize(s.request(role), s.response, course, content, sessionId, {
          ...body,
          authorizedBy: "999",
          newIp: "203.0.113.1"
        })
      ).resolves.toEqual({ result: "AUTHORIZED" });
      expect(s.sessions.authorizeIpChange).toHaveBeenCalledWith({
        canvasIssuer: issuer,
        canvasUserId: "55",
        courseId: course,
        contentId: content,
        sessionId,
        expectedAuthorizedIp: body.expectedAuthorizedIp,
        newIp: "198.51.100.2",
        blockedEventId: "12",
        authorizedBy: "42",
        reason: body.reason
      });
    }
  );
  it("maps stale transactional authorization to conflict", async () => {
    const s = setup();
    s.database.query.mockResolvedValue({ rows: [{ canvas_user_id: "55", ip_address: "198.51.100.2" }] });
    s.sessions.authorizeIpChange.mockResolvedValue("STALE_AUTHORIZATION");
    await expect(
      s.controller.authorize(s.request(), s.response, course, content, sessionId, body)
    ).rejects.toMatchObject({ status: 409 });
  });
  it("returns at most 50 reservations with a continuation cursor", async () => {
    const s = setup();
    const rows = Array.from({ length: 51 }, (_, i) => ({ id: String(i) }));
    s.database.query.mockResolvedValue({ rows });
    await expect(s.controller.list(s.request(), s.response, course, content)).resolves.toEqual({
      sessions: rows.slice(0, 50),
      nextCursor: "49"
    });
  });
});

describe("administrative release", () => {
  const releaseBody = { reason: "Verified identity", identityVerified: true, riskAcknowledged: true };
  it.each(["Administrator", "Instructor"])("allows scoped release for %s", async (role) => {
    const s = setup();
    s.database.query.mockResolvedValue({ rows: [{ canvas_user_id: "99" }] });
    await expect(
      s.controller.release(s.request(role), s.response, course, content, sessionId, releaseBody)
    ).resolves.toEqual({ result: "RELEASED" });
    expect(s.sessions.release).toHaveBeenCalledWith({
      canvasIssuer: issuer,
      canvasUserId: "99",
      courseId: course,
      contentId: content,
      sessionId,
      authorizedBy: "42",
      reason: releaseBody.reason
    });
  });
  it("requires risk acknowledgment", async () => {
    const s = setup();
    await expect(
      s.controller.release(s.request(), s.response, course, content, sessionId, {
        ...releaseBody,
        riskAcknowledged: false
      })
    ).rejects.toMatchObject({ status: 400 });
    expect(s.sessions.release).not.toHaveBeenCalled();
  });
  it("rejects missing action token", async () => {
    const s = setup();
    await expect(
      s.controller.release(s.request("Instructor", false), s.response, course, content, sessionId, releaseBody)
    ).rejects.toMatchObject({ status: 403 });
    expect(s.sessions.release).not.toHaveBeenCalled();
  });
});
