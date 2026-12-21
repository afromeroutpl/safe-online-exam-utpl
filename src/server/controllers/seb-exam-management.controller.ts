import { isIP } from "node:net";
import { Body, Controller, Get, Param, Post, Query, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { AppConfig } from "../config/app-config.js";
import { PostgresDatabase } from "../data/postgres-client.js";
import { queryRows } from "../data/postgres/collection-store.js";
import { apiError, noUserSession } from "../http/api-error.js";
import { setSecretResponseHeaders } from "../http/response-headers.js";
import { isVerifiedAccountAdmin, verifiedLtiPrincipal } from "../security/verified-lti-principal.js";
import { AdminAuthorizationService } from "../services/admin-authorization.service.js";
import { AssessmentAuthorizationService } from "../services/assessment-authorization.service.js";
import { AssessmentService } from "../services/assessment.service.js";
import { canonicalSebConfigContentId } from "../services/seb-config-grant.service.js";
import { SebExamSessionService } from "../services/seb-exam-session.service.js";

const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/iu;

@Controller("/api/seb/exam-management/:courseId/:contentId")
export class SebExamManagementController {
  constructor(
    private readonly config: AppConfig,
    private readonly database: PostgresDatabase,
    private readonly admins: AdminAuthorizationService,
    private readonly instructors: AssessmentAuthorizationService,
    private readonly assessments: AssessmentService,
    private readonly sessions: SebExamSessionService
  ) {}

  private async scope(request: Request, courseId: string, contentId: string, mutation = false) {
    const principal = verifiedLtiPrincipal(request);
    if (!principal) return noUserSession();
    const settings = this.config.value.seb.examSession;
    const canonical = canonicalSebConfigContentId(contentId);
    if (!settings.enabled || !canonical || !/^\d+$/u.test(courseId))
      return apiError(404, "Exam management unavailable");
    if (isVerifiedAccountAdmin(principal)) {
      if (!settings.adminManagementEnabled) return apiError(403, "Exam management disabled");
      await this.admins.requireAdminForCourse(request, courseId, mutation);
      const assessment = await this.assessments.getAssessmentRecord(canonical);
      if (!assessment || assessment.courseId !== courseId || assessment.id !== canonical)
        return apiError(404, "Assessment not found");
    } else {
      if (!settings.instructorManagementEnabled) return apiError(403, "Exam management disabled");
      await this.instructors.requireInstructorForAssessment(request, courseId, canonical, mutation);
    }
    return { principal, canonical, values: [principal.issuer, courseId, canonical] };
  }

  @Get("/sessions")
  async list(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
    @Param("courseId") courseId: string,
    @Param("contentId") contentId: string,
    @Query("studentId") studentId?: string,
    @Query("after") after?: string
  ) {
    setSecretResponseHeaders(response);
    const scope = await this.scope(request, courseId, contentId);
    if (
      (studentId !== undefined && (typeof studentId !== "string" || !/^\d{1,20}$/u.test(studentId))) ||
      (after !== undefined && (typeof after !== "string" || !UUID.test(after)))
    )
      return apiError(400, "Invalid filter");
    const rows = await queryRows<{ id: string }>(
      this.database,
      `SELECT id, canvas_user_id, status, host(initial_ip_address) AS initial_ip_address, host(authorized_ip_address) AS authorized_ip_address, host(last_ip_address) AS last_ip_address, created_at, started_at, updated_at FROM seb_exam_sessions WHERE canvas_issuer=$1 AND course_id=$2 AND content_id=$3 AND ($4::text IS NULL OR canvas_user_id=$4) AND ($5::uuid IS NULL OR id>$5::uuid) ORDER BY id LIMIT 51`,
      [...scope.values, studentId ?? null, after ?? null]
    );
    return { sessions: rows.slice(0, 50), nextCursor: rows.length > 50 ? rows[49].id : null };
  }

  @Get("/sessions/:sessionId/events")
  async events(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
    @Param("courseId") courseId: string,
    @Param("contentId") contentId: string,
    @Param("sessionId") sessionId: string,
    @Query("before") before?: string
  ) {
    setSecretResponseHeaders(response);
    const scope = await this.scope(request, courseId, contentId);
    if (!UUID.test(sessionId) || (before !== undefined && (typeof before !== "string" || !/^\d{1,18}$/u.test(before))))
      return apiError(400, "Invalid session or cursor");
    const rows = await queryRows<{ id: string }>(
      this.database,
      `SELECT e.id::text AS id, e.event_type, host(e.ip_address) AS ip_address, host(e.previous_ip_address) AS previous_ip_address, e.authorized_by, e.reason, e.created_at FROM seb_exam_session_events e INNER JOIN seb_exam_sessions s ON s.id=e.exam_session_id WHERE s.canvas_issuer=$1 AND s.course_id=$2 AND s.content_id=$3 AND s.id=$4::uuid AND ($5::bigint IS NULL OR e.id<$5::bigint) ORDER BY e.id DESC LIMIT 51`,
      [...scope.values, sessionId, before ?? null]
    );
    return { events: rows.slice(0, 50), nextCursor: rows.length > 50 ? rows[49].id : null };
  }

  @Post("/sessions/:sessionId/authorize-ip")
  async authorize(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
    @Param("courseId") courseId: string,
    @Param("contentId") contentId: string,
    @Param("sessionId") sessionId: string,
    @Body() body: unknown
  ) {
    setSecretResponseHeaders(response);
    const scope = await this.scope(request, courseId, contentId, true);
    const input = body as {
      eventId?: unknown;
      expectedAuthorizedIp?: unknown;
      reason?: unknown;
      identityVerified?: unknown;
    } | null;
    if (
      !UUID.test(sessionId) ||
      !input ||
      typeof input.eventId !== "string" ||
      !/^\d{1,18}$/u.test(input.eventId) ||
      typeof input.expectedAuthorizedIp !== "string" ||
      !isIP(input.expectedAuthorizedIp) ||
      typeof input.reason !== "string" ||
      !input.reason.trim() ||
      input.reason.length > 1024 ||
      input.identityVerified !== true
    )
      return apiError(400, "Invalid authorization request");
    const rows = await queryRows<{ canvas_user_id: string; ip_address: string }>(
      this.database,
      `SELECT s.canvas_user_id, host(e.ip_address) AS ip_address FROM seb_exam_sessions s INNER JOIN seb_exam_session_events e ON e.exam_session_id=s.id WHERE s.canvas_issuer=$1 AND s.course_id=$2 AND s.content_id=$3 AND s.id=$4::uuid AND e.id=$5::bigint AND e.event_type IN ('IP_CHANGE_DENIED','IP_SUBNET_CHANGE_DENIED') AND e.ip_address IS NOT NULL AND e.id>COALESCE((SELECT max(a.id) FROM seb_exam_session_events a WHERE a.exam_session_id=s.id AND a.event_type='IP_CHANGE_AUTHORIZED'),0)`,
      [...scope.values, sessionId, input.eventId]
    );
    const event = rows[0];
    if (!event) return apiError(404, "Eligible blocked IP event not found");
    const result = await this.sessions.authorizeIpChange({
      canvasIssuer: scope.principal.issuer,
      canvasUserId: event.canvas_user_id,
      courseId,
      contentId: scope.canonical,
      sessionId,
      expectedAuthorizedIp: input.expectedAuthorizedIp,
      newIp: event.ip_address,
      blockedEventId: input.eventId,
      authorizedBy: scope.principal.canvasUserId,
      reason: input.reason
    });
    if (result === "SESSION_NOT_FOUND") return apiError(404, "Reservation not found");
    if (result === "STALE_AUTHORIZATION") return apiError(409, "Authorization changed; refresh the reservation");
    return { result };
  }
  @Post("/sessions/:sessionId/release")
  async release(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
    @Param("courseId") courseId: string,
    @Param("contentId") contentId: string,
    @Param("sessionId") sessionId: string,
    @Body() body: unknown
  ) {
    setSecretResponseHeaders(response);
    const scope = await this.scope(request, courseId, contentId, true);
    const input = body as { reason?: unknown; identityVerified?: unknown; riskAcknowledged?: unknown } | null;
    if (
      !UUID.test(sessionId) ||
      !input ||
      typeof input.reason !== "string" ||
      !input.reason.trim() ||
      input.reason.length > 1024 ||
      input.identityVerified !== true ||
      input.riskAcknowledged !== true
    )
      return apiError(400, "Invalid release request");
    const rows = await queryRows<{ canvas_user_id: string }>(
      this.database,
      `SELECT canvas_user_id FROM seb_exam_sessions WHERE canvas_issuer=$1 AND course_id=$2 AND content_id=$3 AND id=$4::uuid`,
      [...scope.values, sessionId]
    );
    if (!rows[0]) return apiError(404, "Reservation not found");
    const released = await this.sessions.release({
      canvasIssuer: scope.principal.issuer,
      canvasUserId: rows[0].canvas_user_id,
      courseId,
      contentId: scope.canonical,
      sessionId,
      authorizedBy: scope.principal.canvasUserId,
      reason: input.reason
    });
    if (!released) return apiError(409, "Reservation is no longer active");
    return { result: "RELEASED" };
  }
}
