import { createHmac } from "node:crypto";
import { serverMessage } from "../http/server-i18n.js";
import { diagnostics } from "../diagnostics/runtime.js";
import { Controller, Get, Head, Post, Param, Query, Req, Res, Body, Headers } from "@nestjs/common";
import type { Request, Response } from "express";
import { regenerateSession, saveSession } from "../http/session-lifecycle.js";
import type { ContentSebSetting, ExternalToolConfig, QuizSebSetting } from "../../shared/models.js";
import { parseNewQuizContentId, urlRuleShortcutPayloads } from "../../shared/models.js";
import { AppConfig, isNativeApplicationPilotCourse } from "../config/app-config.js";
import { RepositoryProvider } from "../data/repositories.js";
import { NativeApplicationCatalog } from "../services/native-application-catalog.js";
import {
  resolveNativeApplicationLaunchSnapshot,
  recoverNativeApplicationGrantSnapshot
} from "../services/native-application-launch-policy.js";
import type {
  NativeApplicationGrantReference,
  NativeApplicationSnapshot
} from "../services/native-application-snapshot.js";
import { apiError } from "../http/api-error.js";
import { createSebConfigGrantActionToken } from "../http/action-token.js";
import { absoluteUrl, sebSchemeUrl } from "../http/request-url.js";
import { requireSebConfigGrantRequestIntegrity } from "../http/request-integrity.js";
import { renderAppShell, renderFallbackHtml } from "../http/app-shell.js";
import {
  setPrivateNoStoreResponseHeaders,
  setSecretResponseHeaders,
  setSebDownloadResponseHeaders,
  setSensitiveSebResponseHeaders
} from "../http/response-headers.js";
import { createVerifiedLtiPrincipal, verifiedLtiPrincipal } from "../security/verified-lti-principal.js";
import type { VerifiedLtiPrincipal } from "../security/verified-lti-principal.js";
import { consumePublicBudget } from "../security/public-admission.js";
import { DistributedAdmissionService, hasBoundedLtiValidationEnvelope } from "../security/distributed-admission.js";
import {
  clearLtiOidcBrowserTransactionCookie,
  matchingLtiOidcBrowserTransactionCookie
} from "../security/lti-oidc-browser-binding.js";
import { AssessmentService } from "../services/assessment.service.js";
import { LtiService } from "../services/lti.service.js";
import { LtiStateService } from "../services/lti-state.service.js";
import { SebAccessProofService } from "../services/seb-access-proof.service.js";
import {
  canonicalSebConfigContentId,
  sameSebConfigSettingsFingerprint,
  type SebConfigGrantDownloadAcquisition,
  type ConsumedSebConfigGrant,
  type SebExamGrantBinding,
  type SebBrowserLaunchPurpose,
  SebConfigGrantRateLimitError,
  SebConfigGrantService
} from "../services/seb-config-grant.service.js";
import { SebExamSessionService } from "../services/seb-exam-session.service.js";
import { SebConfigKeyService } from "../services/seb-config-key.service.js";
import { SebConfigurationService } from "../services/seb-configuration.service.js";
import { SebDetector } from "../services/seb-detector.service.js";
import {
  CanvasApiAuthorizationError,
  CanvasApiPermissionError,
  CanvasApiRequestError,
  CanvasApiService
} from "../services/canvas-api.service.js";
import { SebSessionHandoffService, sebCanvasSessionPath } from "../services/seb-session-handoff.service.js";
import {
  browserLaunchHandoffPath,
  configGrantEndpoint,
  consumePendingSebLaunch,
  firstHeader,
  isConfiguredCanvasUrl,
  isDirectLtiLaunchReplay,
  isExpectedQuizUrl,
  isExpectedSetupCheckUrl,
  isSafeConfigNavigation,
  normalizedPublicSebContentId,
  proofGenerationDigest,
  renderYouTubeToolPage,
  requiresStudentSessionHandoff,
  resolveClassicCanvasUrl,
  sanitizeFileToken,
  sebConfigPath
} from "./seb-controller-helpers.js";
import {
  AssessmentNotAvailableError,
  SebContentCoordinator,
  type SebConfigGrantTarget,
  type SebLaunchContentView,
  type SebRequirementStatus
} from "./seb-content-coordinator.js";

@Controller()
export class SebController {
  private readonly contentCoordinator: SebContentCoordinator;
  private setupCheckConfigCache?: Promise<Buffer>;
  constructor(
    private readonly config: AppConfig,
    private readonly ltiService: LtiService,
    private readonly ltiState: LtiStateService,
    private readonly assessments: AssessmentService,
    private readonly sebDetector: SebDetector,
    private readonly sebConfig: SebConfigurationService,
    private readonly configKey: SebConfigKeyService,
    private readonly proofService: SebAccessProofService,
    private readonly configGrants: SebConfigGrantService,
    private readonly distributedAdmission: DistributedAdmissionService,
    private readonly canvasApi?: CanvasApiService,
    private readonly sessionHandoff?: SebSessionHandoffService,
    private readonly repositories?: RepositoryProvider,
    private readonly examSessions?: SebExamSessionService
  ) {
    this.contentCoordinator = new SebContentCoordinator(
      config,
      assessments,
      sebConfig,
      configKey,
      canvasApi,
      sessionHandoff
    );
  }

  @Get("/seb/quiz/:courseId/:quizId")
  async enforceQuiz(
    @Req() request: Request,
    @Res() response: Response,
    @Param("courseId") courseId: string,
    @Param("quizId") quizId: string,
    @Query("canvas_url") canvasUrl?: string,
    @Query("user_id") userId?: string
  ): Promise<void> {
    const principal = verifiedLtiPrincipal(request);
    const normalizedQuizId = normalizedPublicSebContentId(quizId);
    if (!principal || principal.courseId !== courseId || !normalizedQuizId || parseNewQuizContentId(normalizedQuizId)) {
      response.status(403).send(serverMessage("server.seb.launchBeforeDownload"));
      return;
    }
    const setting = await this.assessments.getSebSettingForQuiz(normalizedQuizId);
    if (!setting?.sebRequired || this.sebDetector.isRequestFromSeb(request, setting)) {
      response.redirect(resolveClassicCanvasUrl(this.config, courseId, normalizedQuizId, canvasUrl, undefined));
      return;
    }
    const canonicalContentId = canonicalSebConfigContentId(normalizedQuizId);
    if (!canonicalContentId) {
      response.status(404).send(serverMessage("server.quiz.assessmentMissing"));
      return;
    }
    const configPath = configGrantEndpoint(courseId, canonicalContentId);
    const readinessRecommended = await this.studentReadinessRecommended(principal);
    response.send(
      renderAppShell({
        title: serverMessage("server.seb.requiredTitle"),
        view: "seb-required",
        initialData: {
          courseId,
          quizId: normalizedQuizId,
          userId,
          canvasUrl,
          browserReturnUrl: this.canvasCourseHomeUrl(courseId),
          configGrantUrl: configPath,
          configGrantToken: this.configGrantActionToken(request, principal),
          setupCheckLaunchUrl: sebSchemeUrl(request, "/seb/check/config.seb", this.config.getApplicationBaseUrl()),
          sessionReadinessUrl: "/api/seb/session-readiness",
          readinessRecommended
        }
      })
    );
  }

  @Post("/api/seb/config-grant/:courseId/:contentId")
  async issueConfigGrant(
    @Req() request: Request,
    @Param("courseId") courseId: string,
    @Param("contentId") contentId: string,
    @Body() body: Record<string, unknown> = {}
  ): Promise<Record<string, unknown>> {
    const principal = verifiedLtiPrincipal(request);
    if (!principal || principal.courseId !== courseId) {
      return apiError(403, serverMessage("server.seb.verifiedLaunch"), { error_code: "LTI_PRINCIPAL_REQUIRED" });
    }
    requireSebConfigGrantRequestIntegrity(request, this.config, principal);
    if (requiresStudentSessionHandoff(principal)) {
      if (!this.canvasApi || !(await this.canvasApi.hasSessionTokenAccess(principal.canvasUserId))) {
        return apiError(403, serverMessage("server.seb.connectionRequired"), {
          error_code: "CANVAS_SESSION_AUTHORIZATION_REQUIRED"
        });
      }
    }
    try {
      const target = await this.resolveLaunchTarget(principal, courseId, contentId);
      if (!target) {
        return apiError(409, serverMessage("server.seb.notConfigured"), {
          error_code: "SEB_CONFIGURATION_UNAVAILABLE"
        });
      }
      const launchAdmission = await this.contentCoordinator.authorizeLaunch(principal, target);
      const examBinding = await this.reserveExamGrant(request, principal, courseId, target.canonicalContentId);
      const grant = await this.configGrants.mintGrant(
        request,
        principal,
        courseId,
        target.canonicalContentId,
        target.settingsFingerprint,
        launchAdmission,
        target.nativeSnapshot,
        Boolean(target.setting.startPassword),
        ...(examBinding ? ([examBinding] as const) : [])
      );
      if (
        !(await this.finalizeCourseScopedGrant(
          courseId,
          target,
          () => this.configGrants.revokeGrant(grant),
          !launchAdmission
        ))
      ) {
        return apiError(409, serverMessage("server.seb.configChanged"), {
          error_code: "SEB_CONFIGURATION_UNAVAILABLE"
        });
      }
      const configPath = sebConfigPath(courseId, target.canonicalContentId, grant);
      const sebLaunchUrl = sebSchemeUrl(request, configPath, this.config.getApplicationBaseUrl());
      const launchMode = target.setting.startPassword && !this.grantReuseSettings().enabled ? "download" : "protocol";
      const launchPurpose: SebBrowserLaunchPurpose =
        body.handoffPurpose === "student-list" ? "student-list" : "assessment";
      const browserReturnUrl = this.canvasCourseHomeUrl(courseId);
      let handoffToken: string;
      try {
        handoffToken = await this.configGrants.mintBrowserLaunchHandoff({
          sebLaunchUrl,
          browserReturnUrl,
          launchPurpose,
          launchMode
        });
      } catch (error) {
        await this.configGrants.revokeGrant(grant);
        throw error;
      }
      diagnostics.record("configuration.authorized", { outcome: "succeeded" });
      console.info(
        JSON.stringify({
          event: "seb_config_grant_authorized",
          ...(launchAdmission ? { attemptId: launchAdmission.attemptId, method: launchAdmission.method } : {})
        })
      );
      return {
        success: true,
        sebLaunchUrl,
        launchMode,
        handoffUrl: browserLaunchHandoffPath(handoffToken),
        expiresInSeconds: this.configGrants.getTokenTtlSeconds()
      };
    } catch (error) {
      if (error instanceof ExamReservationDenied) {
        return apiError(409, serverMessage("server.seb.exclusiveSessionDenied"), { error_code: error.reason });
      }
      if (error instanceof NativeApplicationPilotError) {
        return apiError(409, serverMessage("server.seb.nativePilotUnavailable"), {
          error_code: "NATIVE_APPLICATION_POLICY_UNAVAILABLE"
        });
      }
      if (error instanceof SebConfigGrantRateLimitError) {
        return apiError(429, serverMessage("server.seb.configRateLimit"), { error_code: "RATE_LIMITED" });
      }
      if (error instanceof AssessmentNotAvailableError) {
        const invalidCanvasResponse = error.reason === "invalid_availability";
        const status = invalidCanvasResponse ? 503 : 409;
        logConfigGrantDenial(error.attemptId, error.reason, status);
        return apiError(
          status,
          invalidCanvasResponse
            ? serverMessage("server.seb.availabilityUnverified")
            : serverMessage("server.seb.assessmentUnavailable"),
          {
            error_code: invalidCanvasResponse ? "CANVAS_AVAILABILITY_UNVERIFIED" : "ASSESSMENT_NOT_AVAILABLE",
            reason: error.reason
          }
        );
      }
      if (error instanceof CanvasApiAuthorizationError || error instanceof CanvasApiPermissionError) {
        logConfigGrantDenial(launchAttemptIdFromError(error), "canvas_authorization", 403);
        return apiError(403, serverMessage("server.seb.authorizationRequired"), {
          error_code: "CANVAS_SESSION_AUTHORIZATION_REQUIRED"
        });
      }
      if (error instanceof CanvasApiRequestError) {
        logConfigGrantDenial(launchAttemptIdFromError(error), "canvas_unverified", error.status);
        return apiError(error.status === 429 ? 429 : 503, serverMessage("server.seb.availabilityUnverified"), {
          error_code: "CANVAS_AVAILABILITY_UNVERIFIED"
        });
      }
      throw error;
    }
  }

  @Post("/api/seb/session-readiness")
  async verifyStudentSessionReadiness(
    @Req() request: Request,
    @Body() _body: Record<string, unknown> = {}
  ): Promise<Record<string, unknown>> {
    const principal = verifiedLtiPrincipal(request);
    if (!principal || !requiresStudentSessionHandoff(principal)) {
      return apiError(403, serverMessage("server.seb.verifiedStudent"), { error_code: "LTI_STUDENT_REQUIRED" });
    }
    requireSebConfigGrantRequestIntegrity(request, this.config, principal);
    if (!this.canvasApi) {
      return apiError(503, serverMessage("server.seb.handoffUnavailable"), {
        error_code: "CANVAS_SESSION_UNAVAILABLE"
      });
    }
    try {
      // Do not expose or retain the returned URL. A successful response proves
      // the student token can create the same Canvas session link used at exam
      // configuration download time.
      await this.canvasApi.getSessionToken(principal.canvasUserId, this.canvasCourseHomeUrl(principal.courseId));
      const handoffToken = await this.configGrants.mintBrowserLaunchHandoff({
        sebLaunchUrl: sebSchemeUrl(request, "/seb/check/config.seb", this.config.getApplicationBaseUrl()),
        browserReturnUrl: this.canvasCourseHomeUrl(principal.courseId),
        launchPurpose: "setup-check"
      });
      return {
        success: true,
        checks: { canvasSessionAuthorization: true },
        handoffUrl: browserLaunchHandoffPath(handoffToken)
      };
    } catch (error) {
      if (error instanceof CanvasApiAuthorizationError || error instanceof CanvasApiPermissionError) {
        return apiError(403, serverMessage("server.seb.reconnect"), {
          error_code: "CANVAS_SESSION_AUTHORIZATION_REQUIRED"
        });
      }
      return apiError(502, serverMessage("server.seb.connectionUnverified"), {
        error_code: "CANVAS_SESSION_READINESS_FAILED"
      });
    }
  }

  @Post("/api/seb/session-readiness/dismiss")
  async dismissStudentReadinessPrompt(@Req() request: Request): Promise<Record<string, unknown>> {
    const principal = verifiedLtiPrincipal(request);
    if (!principal || !requiresStudentSessionHandoff(principal)) {
      return apiError(403, serverMessage("server.seb.verifiedStudent"), { error_code: "LTI_STUDENT_REQUIRED" });
    }
    requireSebConfigGrantRequestIntegrity(request, this.config, principal);
    if (!this.canvasApi) {
      return apiError(503, serverMessage("server.seb.handoffUnavailable"), {
        error_code: "CANVAS_SESSION_UNAVAILABLE"
      });
    }
    // This is only a prompt preference. It is intentionally separate from the
    // readiness result and never grants durable device trust.
    await this.canvasApi.dismissStudentReadinessPrompt(principal.canvasUserId);
    return { success: true };
  }

  @Get("/seb/session/:courseId/:contentId/:token")
  async canvasSessionPage(
    @Res() response: Response,
    @Param("courseId") courseId: string,
    @Param("contentId") contentId: string,
    @Param("token") token: string
  ): Promise<void> {
    setSecretResponseHeaders(response);
    const record = await this.sessionHandoff?.getSessionStart(token, courseId, contentId);
    response.status(record ? 200 : 410).send(
      renderAppShell({
        title: record ? serverMessage("server.seb.openingQuiz") : serverMessage("server.seb.reopenQuiz"),
        view: "seb-session-start",
        initialData: {
          startPath: record ? sebCanvasSessionPath(courseId, contentId, token) : undefined,
          canvasOrigin: new URL(this.config.getCanvasDomain()).origin,
          error: record ? undefined : serverMessage("server.seb.expiredLink")
        }
      })
    );
  }

  @Post("/seb/session/:courseId/:contentId/:token")
  async startCanvasSession(
    @Req() request: Request,
    @Res() response: Response,
    @Param("courseId") courseId: string,
    @Param("contentId") contentId: string,
    @Param("token") token: string,
    @Body() body: { configKeyHash?: string } = {}
  ): Promise<void> {
    setSecretResponseHeaders(response);
    const fail = (status: number, message: string) => response.status(status).json({ success: false, message });
    const base = this.config.getApplicationBaseUrl() || this.config.toolUrl;
    if (
      !base ||
      request.header("origin") !== new URL(base).origin ||
      !body ||
      typeof body.configKeyHash !== "string" ||
      !/^[a-f0-9]{64}$/u.test(body.configKeyHash)
    ) {
      fail(403, serverMessage("server.seb.freshLaunch"));
      return;
    }
    if (
      !consumePublicBudget(request, "seb-session-start", 1_200) ||
      !(await this.distributedAdmission.consumeRequestIp(request, "seb-session-start-ip", 2_400))
    ) {
      fail(429, serverMessage("server.seb.launchRateLimit"));
      return;
    }
    const record = await this.sessionHandoff?.consumeSessionStart(
      token,
      courseId,
      contentId,
      body.configKeyHash,
      new URL(sebCanvasSessionPath(courseId, contentId, token), base).toString(),
      ...(this.config.value.seb.examSession?.enabled
        ? ([
            (candidate: import("../services/seb-session-handoff.service.js").SebCanvasSessionStart) =>
              this.authorizeExclusiveHandoff(request, candidate, false)
          ] as const)
        : [])
    );
    // Never let a legacy capability enter a pilot course or vice versa.
    if (
      !record ||
      this.usesNativeApplicationPilot(courseId) !== !!record.nativePolicyReference ||
      !this.sessionHandoff ||
      !this.canvasApi
    ) {
      fail(403, serverMessage("server.seb.invalidLaunch"));
      return;
    }
    diagnostics.bind({
      attemptId: record.attemptId,
      courseId,
      contentId,
      ...(typeof record.diagnosticsFlowId === "string" ? { flowId: record.diagnosticsFlowId } : {}),
      subjectKey: diagnostics.subject(record.canvasUserId)
    });
    let proofIds: string[] = [];
    try {
      const snapshot = record.nativePolicyReference
        ? await this.recoverNativeSnapshot(courseId, contentId, record.nativePolicyReference)
        : undefined;
      const target = await this.resolveCurrentConfiguredTarget(courseId, contentId, snapshot);
      if (!target || !sameSebConfigSettingsFingerprint(record.settingsFingerprint, target.settingsFingerprint)) {
        fail(409, serverMessage("server.seb.settingsChanged"));
        return;
      }
      const admission = await this.contentCoordinator.authorizeLearnerLaunch(
        record.canvasUserId,
        courseId,
        target,
        record.attemptId
      );
      proofIds = await this.sessionHandoff.registerConfig(
        courseId,
        contentId,
        target.settingsFingerprint,
        record.configKey,
        record.returnTo,
        admission,
        record.nativePolicyReference,
        record.exclusiveSession ? { ...record.exclusiveSession, canvasUserId: record.canvasUserId } : undefined
      );
      if (
        !(await this.finalizeCourseScopedGrant(
          courseId,
          target,
          () => this.sessionHandoff!.revokeConfigs(proofIds),
          false
        ))
      ) {
        fail(409, serverMessage("server.seb.settingsChanged"));
        return;
      }
      // Canvas accepts this URL for only seconds. Mint it after native SEB
      // password/application prompts, immediately before browser navigation.
      if (!(await this.authorizeExclusiveHandoff(request, record, true))) {
        await this.sessionHandoff.revokeConfigs(proofIds);
        fail(403, serverMessage("server.seb.exclusiveSessionDenied"));
        return;
      }
      const sessionUrl = await this.canvasApi.getSessionToken(record.canvasUserId, record.returnTo);
      response.json({ success: true, sessionUrl });
      diagnostics.record("canvas.session_started", { outcome: "succeeded" });
      console.info(JSON.stringify({ event: "seb_canvas_session_started", attemptId: admission.attemptId }));
    } catch (error) {
      await this.sessionHandoff.revokeConfigs(proofIds);
      if (error instanceof NativeApplicationPilotError) {
        fail(409, serverMessage("server.seb.nativePilotUnavailable"));
        return;
      }
      const denied =
        error instanceof AssessmentNotAvailableError ||
        error instanceof CanvasApiAuthorizationError ||
        error instanceof CanvasApiPermissionError;
      fail(
        denied ? 403 : 503,
        denied ? serverMessage("server.seb.quizUnavailable") : serverMessage("server.seb.cannotOpenQuiz")
      );
    }
  }

  @Get("/seb/config/:courseId/:contentId.seb")
  async downloadConfig(
    @Req() request: Request,
    @Res() response: Response,
    @Param("courseId") courseId: string,
    @Param("contentId") contentId: string,
    @Query("grant") grant?: string
  ): Promise<void> {
    if (request.method?.toUpperCase() === "HEAD") {
      await this.inspectConfigDownload(response, courseId, contentId, grant, request);
      return;
    }
    if (
      !consumePublicBudget(request, "seb-config-download", 1_200) ||
      !(await this.distributedAdmission.consumeRequestIp(request, "seb-config-download-ip", 2_400))
    ) {
      response.status(429).setHeader("retry-after", "60").send(serverMessage("server.seb.configRateLimit"));
      return;
    }
    const canonicalContentId = canonicalSebConfigContentId(contentId);
    if (!canonicalContentId) {
      response.status(403).setHeader("cache-control", "no-store").send(serverMessage("server.seb.invalidGrant"));
      return;
    }
    const reuse = this.grantReuseSettings();
    if (this.config.value.seb.examSession?.enabled) {
      const inspected = await this.configGrants.inspectGrant(grant, courseId, canonicalContentId, reuse);
      if (!inspected || !(await this.authorizeExclusiveDownload(request, inspected))) {
        response
          .status(403)
          .setHeader("cache-control", "no-store")
          .send(serverMessage("server.seb.exclusiveSessionDenied"));
        return;
      }
    }
    const acquisition =
      typeof this.configGrants.acquireGrantForDownload === "function"
        ? await this.configGrants.acquireGrantForDownload(grant, courseId, canonicalContentId, reuse)
        : ((await this.configGrants
            .consumeGrant(grant, courseId, canonicalContentId)
            .then((value) => (value ? { grant: value } : null))) as SebConfigGrantDownloadAcquisition | null);
    const consumedGrant = acquisition?.grant || null;
    if (consumedGrant)
      diagnostics.bind({
        courseId,
        contentId: canonicalContentId || undefined,
        attemptId: consumedGrant.launchAttemptId || undefined,
        flowId: consumedGrant.launchAdmission?.diagnosticsFlowId || diagnostics.current()?.flowId,
        subjectKey: diagnostics.subject(consumedGrant.canvasUserId)
      });
    // A change of pilot mode invalidates outstanding, unused launch permits.
    if (!consumedGrant || this.usesNativeApplicationPilot(courseId) !== !!consumedGrant.nativePolicyReference) {
      response.status(403).setHeader("cache-control", "no-store").send(serverMessage("server.seb.invalidGrant"));
      return;
    }
    if (consumedGrant.launchAdmissionRequired && consumedGrant.launchAdmission === null) {
      console.warn(
        JSON.stringify({
          event: "seb_launch_admission_expired",
          ...(consumedGrant.launchAttemptId ? { attemptId: consumedGrant.launchAttemptId } : {})
        })
      );
      response.status(403).setHeader("cache-control", "no-store").send(serverMessage("server.seb.availabilityExpired"));
      return;
    }
    try {
      const snapshot = consumedGrant.nativePolicyReference
        ? await this.recoverNativeSnapshot(courseId, canonicalContentId, consumedGrant.nativePolicyReference)
        : undefined;
      // The institutional pilot supports delegated learner launches only.
      if (snapshot && (!consumedGrant.requiresSessionHandoff || !consumedGrant.launchAdmission)) {
        response.status(403).setHeader("cache-control", "no-store").send(serverMessage("server.seb.invalidGrant"));
        return;
      }
      const target = consumedGrant.launchAdmission
        ? await this.resolveCurrentConfiguredTarget(courseId, canonicalContentId, snapshot)
        : await this.resolveCurrentConfigGrantTarget(courseId, canonicalContentId, snapshot);
      if (!target || !sameSebConfigSettingsFingerprint(consumedGrant.settingsFingerprint, target.settingsFingerprint)) {
        console.warn(
          JSON.stringify({
            event: "seb_configuration_invalidated",
            ...(consumedGrant.launchAttemptId ? { attemptId: consumedGrant.launchAttemptId } : {}),
            reason: "settings_fingerprint"
          })
        );
        response.status(403).setHeader("cache-control", "no-store").send(serverMessage("server.seb.invalidGrant"));
        return;
      }
      const generated = acquisition?.preparedConfigBytes
        ? {
            buffer: acquisition.preparedConfigBytes,
            handoffDocumentIds: acquisition.preparedHandoffDocumentIds || []
          }
        : await this.generateConfigForGrant(
            courseId,
            canonicalContentId,
            target,
            consumedGrant.canvasUserId,
            consumedGrant.requiresSessionHandoff,
            consumedGrant.launchAdmission,
            ...(consumedGrant.examSessionBinding
              ? ([{ ...consumedGrant.examSessionBinding, issuer: consumedGrant.issuer }] as const)
              : [])
          );
      const current = await this.finalizeCourseScopedGrant(
        courseId,
        target,
        async () => {
          await this.sessionHandoff?.revokeConfigs(generated.handoffDocumentIds);
        },
        !consumedGrant.launchAdmission
      );
      if (!current) {
        await this.sessionHandoff?.revokeConfigs(generated.handoffDocumentIds);
        if (acquisition?.preparationToken) {
          await this.configGrants.failGrantPreparation(grant || "", acquisition.preparationToken);
        }
        response.status(403).setHeader("cache-control", "no-store").send(serverMessage("server.seb.invalidGrant"));
        return;
      }
      if (acquisition && acquisition.preparationToken) {
        const prepared = await this.configGrants.completeGrantPreparation(
          grant!,
          courseId,
          canonicalContentId,
          acquisition.preparationToken,
          generated.buffer,
          generated.handoffDocumentIds
        );
        if (!prepared) {
          await this.sessionHandoff?.revokeConfigs(generated.handoffDocumentIds);
          await this.configGrants.failGrantPreparation(grant || "", acquisition.preparationToken);
          response.status(403).setHeader("cache-control", "no-store").send(serverMessage("server.seb.invalidGrant"));
          return;
        }
      }
      if (!(await this.authorizeExclusiveDownload(request, consumedGrant))) {
        response
          .status(403)
          .setHeader("cache-control", "no-store")
          .send(serverMessage("server.seb.exclusiveSessionDenied"));
        return;
      }
      // Certificate validity may change while a configuration is in the short
      // single-flight cache. Recheck it before serving encrypted output.
      this.sebConfig.assertConfigurationDownloadReady();
      setSebDownloadResponseHeaders(response);
      response
        .status(200)
        .type("application/octet-stream")
        .setHeader(
          "content-disposition",
          `attachment; filename="quiz_${sanitizeFileToken(courseId)}_${sanitizeFileToken(canonicalContentId)}${diagnostics.active(courseId) && consumedGrant.launchAttemptId ? "_diagnostic_" + consumedGrant.launchAttemptId : ""}.seb"`
        )
        .setHeader("content-description", "Safe Online Exam Configuration")
        .send(generated.buffer);
      diagnostics.record("configuration.response_prepared", { outcome: "succeeded" });
      console.info(
        JSON.stringify({
          event: "seb_config_downloaded",
          ...(consumedGrant.launchAdmission ? { attemptId: consumedGrant.launchAdmission.attemptId } : {})
        })
      );
    } catch (error) {
      if (acquisition?.preparationToken) {
        await this.configGrants.failGrantPreparation(grant || "", acquisition.preparationToken);
      }
      if (error instanceof NativeApplicationPilotError) {
        response
          .status(409)
          .setHeader("cache-control", "no-store")
          .send(serverMessage("server.seb.nativePilotUnavailable"));
        return;
      }
      if (error instanceof CanvasApiAuthorizationError || error instanceof CanvasApiPermissionError) {
        response
          .status(403)
          .setHeader("cache-control", "no-store")
          .send(serverMessage("server.seb.connectionUnavailable"));
        return;
      }
      if (error instanceof CanvasApiRequestError) {
        response
          .status(error.status === 429 ? 429 : 503)
          .setHeader("cache-control", "no-store")
          .send(serverMessage("server.seb.sessionUnavailable"));
        return;
      }
      response
        .status(400)
        .setHeader("cache-control", "no-store")
        .send(serverMessage("server.seb.configGenerationFailed"));
    }
  }

  @Head("/seb/config/:courseId/:contentId.seb")
  async inspectConfigDownload(
    @Res() response: Response,
    @Param("courseId") courseId: string,
    @Param("contentId") contentId: string,
    @Query("grant") grant?: string,
    @Req() request?: Request
  ): Promise<void> {
    const canonicalContentId = canonicalSebConfigContentId(contentId);
    const reuse = this.grantReuseSettings();
    const valid = canonicalContentId
      ? reuse.enabled
        ? await this.configGrants.validateGrant(grant, courseId, canonicalContentId, reuse)
        : await this.configGrants.validateGrant(grant, courseId, canonicalContentId)
      : false;
    if (valid && canonicalContentId && this.config.value.seb.examSession?.enabled) {
      const inspected = await this.configGrants.inspectGrant(grant, courseId, canonicalContentId, reuse);
      if (!request || !inspected || !(await this.authorizeExclusiveDownload(request, inspected))) {
        response.status(403).setHeader("cache-control", "no-store").send();
        return;
      }
    }
    if (!valid) {
      response.status(403).setHeader("cache-control", "no-store").send();
      return;
    }
    // Windows SEB validates a configuration URL with HEAD before its single
    // GET download. Do not consume the grant here: only downloadConfig may
    // mint the assessment's session handoff and release encrypted bytes.
    setPrivateNoStoreResponseHeaders(response);
    response.status(200).type("application/octet-stream").send();
  }

  @Get("/seb/config-encryption-certificate.pem")
  downloadConfigEncryptionCertificatePem(@Res() response: Response): void {
    const certificate = this.sebConfig.getEncryptionCertificate();
    if (!certificate) {
      response.status(404).send(serverMessage("server.seb.certificateMissing"));
      return;
    }
    response
      .status(200)
      .type("application/x-pem-file")
      .setHeader("content-disposition", 'attachment; filename="seb-config-encryption-certificate.pem"')
      .setHeader("x-seb-public-key-hash", certificate.publicKeyHash.toString("hex"))
      .send(certificate.pem);
  }

  @Get("/seb/config-encryption-certificate.cer")
  downloadConfigEncryptionCertificateDer(@Res() response: Response): void {
    const certificate = this.sebConfig.getEncryptionCertificate();
    if (!certificate) {
      response.status(404).send(serverMessage("server.seb.certificateMissing"));
      return;
    }
    response
      .status(200)
      .type("application/pkix-cert")
      .setHeader("content-disposition", 'attachment; filename="seb-config-encryption-certificate.cer"')
      .setHeader("x-seb-public-key-hash", certificate.publicKeyHash.toString("hex"))
      .send(certificate.der);
  }

  @Get("/seb/check/config.seb")
  async downloadSetupCheckConfig(@Req() request: Request, @Res() response: Response): Promise<void> {
    if (
      !consumePublicBudget(request, "seb-setup-check-config", 1_200) ||
      !(await this.distributedAdmission.consumeRequestIp(request, "seb-setup-check-config-ip", 2_400))
    ) {
      response.status(429).setHeader("retry-after", "60").send(serverMessage("server.seb.setupRateLimit"));
      return;
    }
    try {
      if (!this.setupCheckConfigCache) {
        this.setupCheckConfigCache = Promise.resolve().then(() => this.generateSetupCheckConfig());
      }
      const generated = await this.setupCheckConfigCache;
      // The setup settings are stable, but certificate readiness is not. Check
      // it on every response even when the encrypted bytes are cached.
      this.sebConfig.assertConfigurationDownloadReady();
      setSebDownloadResponseHeaders(response);
      response
        .status(200)
        .type("application/octet-stream")
        .setHeader("content-disposition", 'attachment; filename="seb-setup-check.seb"')
        .setHeader("content-description", "Safe Online Exam Setup Check Configuration")
        .send(generated);
    } catch {
      this.setupCheckConfigCache = undefined;
      response.status(400).send(serverMessage("server.seb.setupGenerationFailed"));
    }
  }

  @Get("/seb/check")
  setupCheckPage(@Req() request: Request, @Res() response: Response): void {
    const quitUrl = absoluteUrl(request, "/seb/check/quit", this.config.getApplicationBaseUrl());
    response.send(
      renderAppShell({
        title: serverMessage("server.seb.setupCheckTitle"),
        view: "seb-check",
        initialData: {
          proofUrl: "/api/seb/check-proof",
          quitUrl,
          legacyQuitUrl: quitUrl,
          configEncryptionEnabled: !!this.sebConfig.getEncryptionCertificate(),
          serverDetectedSeb: this.sebDetector.isRequestFromSeb(request)
        }
      })
    );
  }

  @Post("/api/seb/check-proof")
  verifySetupCheck(
    @Req() request: Request,
    @Body() body?: { configKeyHash?: string; url?: string }
  ): Record<string, unknown> {
    const expectedConfigKey = this.currentSetupCheckConfigKey();
    const proofUrl = body?.url || "";
    const validUrl = isExpectedSetupCheckUrl(this.config, proofUrl);
    const validProof =
      this.configKey.validateConfigKeyHashForUrl(body?.configKeyHash, proofUrl, expectedConfigKey) ||
      this.configKey.validateConfigKeyHash(request, expectedConfigKey);
    if (!validUrl || !validProof) {
      return apiError(403, serverMessage("server.seb.invalidSetupProof"), {
        error_code: "INVALID_SEB_SETUP_CHECK_PROOF"
      });
    }
    return {
      success: true,
      checks: {
        configKey: true,
        expectedUrl: true
      }
    };
  }

  @Get("/seb/check/quit")
  quitSetupCheck(@Req() request: Request, @Res() response: Response): void {
    const quitUrl = absoluteUrl(request, "/seb/check/quit", this.config.getApplicationBaseUrl());
    response
      .setHeader("x-seb-quit", "true")
      .setHeader("x-seb-exit", "setup-check")
      .send(
        renderAppShell({
          title: serverMessage("server.seb.closingTitle"),
          view: "seb-quit",
          initialData: { quitUrl, legacyQuitUrl: quitUrl, courseId: "setup", quizId: "check" }
        })
      );
  }

  @Get("/seb/config/:courseId/:quizId")
  async redirectConfig(
    @Req() request: Request,
    @Res() response: Response,
    @Param("courseId") courseId: string,
    @Param("quizId") quizId: string
  ): Promise<void> {
    const principal = verifiedLtiPrincipal(request);
    const canonicalContentId = canonicalSebConfigContentId(quizId);
    if (!principal || principal.courseId !== courseId || !canonicalContentId || !isSafeConfigNavigation(request)) {
      response.status(403).setHeader("cache-control", "no-store").send(serverMessage("server.seb.launchFromCanvas"));
      return;
    }
    await this.renderConfigGrantPage(request, response, principal, courseId, canonicalContentId);
  }

  @Post("/seb/launch/:contentId")
  async launchPost(
    @Req() request: Request,
    @Res() response: Response,
    @Param("contentId") contentId: string,
    @Body() body: Record<string, string>
  ): Promise<void> {
    await this.handleSebLaunch(request, response, contentId, body.id_token, body.state);
  }

  @Get("/seb/launch-handoff")
  async launchHandoff(@Res() response: Response, @Query("key") key?: string): Promise<void> {
    const handoff = await this.configGrants.consumeBrowserLaunchHandoff(key);
    const browserReturnUrl =
      handoff?.browserReturnUrl ||
      (await this.configGrants.getBrowserLaunchHandoffReturnUrl(key)) ||
      new URL("/", this.config.getCanvasDomain()).toString();
    setPrivateNoStoreResponseHeaders(response);
    response.send(
      renderAppShell({
        title: serverMessage("server.seb.openingTitle"),
        view: "seb-launching-handoff",
        initialData: handoff || { browserReturnUrl }
      })
    );
  }

  @Get("/seb/launch/:contentId")
  async launchGet(
    @Req() request: Request,
    @Res() response: Response,
    @Param("contentId") contentId: string,
    @Query("connected") _connected?: string
  ): Promise<void> {
    await this.handleSebLaunch(request, response, contentId);
  }

  @Get("/seb/relaunch/:courseId/:contentId")
  async relaunch(
    @Req() request: Request,
    @Res() response: Response,
    @Param("courseId") courseId: string,
    @Param("contentId") contentId: string
  ): Promise<void> {
    setPrivateNoStoreResponseHeaders(response);
    const principal = verifiedLtiPrincipal(request);
    const canonical = canonicalSebConfigContentId(contentId);
    if (!principal || principal.courseId !== courseId || !canonical) {
      response
        .status(403)
        .send(renderFallbackHtml(serverMessage("server.page.reopenTitle"), serverMessage("server.page.reopenHtml")));
      return;
    }
    await this.renderConfigGrantPage(request, response, principal, courseId, canonical);
  }

  @Get("/seb/launch/:contentId/login")
  launchLogin(
    @Res() response: Response,
    @Param("contentId") _contentId: string,
    @Query() query: Record<string, string>
  ): void {
    const params = new URLSearchParams(query);
    response.redirect(`/lti/login?${params.toString()}`);
  }

  @Get("/seb/config/:quizId")
  async legacyConfigRedirect(
    @Req() request: Request,
    @Res() response: Response,
    @Param("quizId") quizId: string
  ): Promise<void> {
    const principal = verifiedLtiPrincipal(request);
    if (!principal || !isSafeConfigNavigation(request)) {
      response.status(403).setHeader("cache-control", "no-store").send(serverMessage("server.seb.launchFromCanvas"));
      return;
    }
    const normalizedQuizId = normalizedPublicSebContentId(quizId);
    if (!normalizedQuizId || parseNewQuizContentId(normalizedQuizId)) {
      response.status(404).setHeader("cache-control", "no-store").send(serverMessage("server.quiz.assessmentMissing"));
      return;
    }
    const quiz = await this.assessments.getQuiz(normalizedQuizId);
    if (!quiz?.courseId || quiz.courseId !== principal.courseId) {
      response.status(404).setHeader("cache-control", "no-store").send(serverMessage("server.quiz.assessmentMissing"));
      return;
    }
    const canonicalContentId = canonicalSebConfigContentId(normalizedQuizId);
    if (!canonicalContentId) {
      response.status(404).setHeader("cache-control", "no-store").send(serverMessage("server.quiz.assessmentMissing"));
      return;
    }
    await this.renderConfigGrantPage(request, response, principal, quiz.courseId, canonicalContentId);
  }

  @Get("/api/seb/tools/:courseId/:quizId")
  async tools(
    @Req() request: Request,
    @Param("courseId") courseId: string,
    @Param("quizId") quizId: string
  ): Promise<Record<string, unknown>> {
    const principal = verifiedLtiPrincipal(request);
    const normalizedContentId = normalizedPublicSebContentId(quizId);
    if (!principal || principal.courseId !== courseId || !normalizedContentId) {
      return apiError(403, serverMessage("server.seb.verifiedLaunch"));
    }
    if (
      !consumePublicBudget(request, "seb-tools", 1_200) ||
      !(await this.distributedAdmission.consumeRequestIp(request, "seb-tools-ip", 2_400))
    ) {
      return apiError(429, serverMessage("server.seb.toolRateLimit"), { error_code: "RATE_LIMITED" });
    }
    const setting = await this.resolveSebSetting(courseId, normalizedContentId);
    if (!setting?.sebRequired || !setting.enabled || !this.effectiveQuitPassword(setting)) {
      return { success: true, tools: [] };
    }
    return {
      success: true,
      tools: [
        ...this.examToolPayloads(setting.externalTools),
        ...urlRuleShortcutPayloads(setting.urlRules, !this.usesNativeApplicationPilot(courseId))
      ]
    };
  }

  @Get("/api/seb/requirement/:courseId/:quizId")
  async requirementStatus(
    @Req() request: Request,
    @Param("courseId") courseId: string,
    @Param("quizId") quizId: string,
    @Res({ passthrough: true }) response?: Response
  ): Promise<Record<string, unknown>> {
    response?.setHeader("cache-control", "private, no-store, max-age=0");
    if (!/^[a-z0-9_-]{1,128}$/iu.test(courseId)) {
      return { success: true, sebRequired: false, globallyReady: false };
    }
    const canonicalContentId = canonicalSebConfigContentId(quizId);
    const parsed = parseNewQuizContentId(canonicalContentId);
    if (!canonicalContentId || (parsed && parsed.courseId !== courseId)) {
      return { success: true, sebRequired: false, globallyReady: false };
    }
    const cached = this.cachedSebRequirementStatus(courseId, canonicalContentId);
    if (cached) {
      return { success: true, ...(await cached) };
    }
    const status = await this.cacheSebRequirementStatus(courseId, canonicalContentId, async () => {
      if (
        !consumePublicBudget(request, "seb-requirement", 12_000) ||
        !(await this.distributedAdmission.consumeRequestIp(request, "seb-requirement-ip", 24_000))
      ) {
        return apiError(429, serverMessage("server.seb.requirementRateLimit"), { error_code: "RATE_LIMITED" });
      }
      const sebRequired = await this.isSebRequirementConfigured(courseId, canonicalContentId);
      return {
        sebRequired,
        globallyReady: await this.globalReadinessDiagnostic(sebRequired, courseId, canonicalContentId)
      };
    });
    return { success: true, ...status };
  }

  @Post("/api/seb/access-proof/:courseId/:quizId")
  async createAccessProof(
    @Req() request: Request,
    @Param("courseId") courseId: string,
    @Param("quizId") quizId: string,
    @Body() body?: { configKeyHash?: string; url?: string },
    @Res({ passthrough: true }) response?: Response
  ): Promise<Record<string, unknown>> {
    setSensitiveSebResponseHeaders(response);
    const normalizedContentId = normalizedPublicSebContentId(quizId);
    if (!normalizedContentId) {
      return apiError(404, serverMessage("server.quiz.settingMissing"));
    }
    if (
      !consumePublicBudget(request, "seb-proof", 1_200) ||
      !(await this.distributedAdmission.consumeRequestIp(request, "seb-proof-ip", 2_400))
    ) {
      return apiError(429, serverMessage("server.seb.proofRateLimit"), { error_code: "RATE_LIMITED" });
    }
    try {
      return await this.createAccessProofForCurrentCourseState(request, courseId, normalizedContentId, body);
    } catch (error) {
      if (error instanceof NativeApplicationPilotError) {
        return apiError(409, serverMessage("server.seb.nativePilotUnavailable"), {
          error_code: "NATIVE_APPLICATION_POLICY_UNAVAILABLE"
        });
      }
      throw error;
    }
  }

  @Post("/api/seb/access-code/:courseId/:quizId")
  async accessCode(
    @Param("courseId") courseId: string,
    @Param("quizId") quizId: string,
    @Headers("x-seb-proof-token") proofToken?: string,
    @Req() request?: Request,
    @Res({ passthrough: true }) response?: Response
  ): Promise<Record<string, unknown>> {
    setSensitiveSebResponseHeaders(response);
    const normalizedContentId = normalizedPublicSebContentId(quizId);
    if (!normalizedContentId || !proofToken || !/^[A-Za-z0-9_-]{43}$/u.test(proofToken) || !request) {
      return apiError(403, serverMessage("server.seb.invalidAccessProof"));
    }
    if (
      !consumePublicBudget(request, "seb-access-code", 1_200) ||
      !(await this.distributedAdmission.consumeRequestIp(request, "seb-access-code-ip", 2_400))
    ) {
      return apiError(429, serverMessage("server.seb.codeRateLimit"), { error_code: "RATE_LIMITED" });
    }
    try {
      return await this.releaseAccessCodeForCurrentCourseState(courseId, normalizedContentId, proofToken, request);
    } catch (error) {
      if (error instanceof NativeApplicationPilotError) {
        return apiError(409, serverMessage("server.seb.nativePilotUnavailable"), {
          error_code: "NATIVE_APPLICATION_POLICY_UNAVAILABLE"
        });
      }
      throw error;
    }
  }

  /**
   * YouTube now requires a Referer or equivalent client identity for embeds.
   * The server-owned page is the embedding document, so the player receives a
   * stable HTTPS origin even when SEB opens a tool in a separate window.
   */
  @Get("/seb/tool/youtube/:videoId")
  youtubeTool(@Param("videoId") videoId: string, @Res() response: Response): void {
    if (!/^[A-Za-z0-9_-]{11}$/u.test(videoId)) {
      response.status(404).send(serverMessage("server.seb.videoMissing"));
      return;
    }
    const appBaseUrl = this.applicationBaseUrl();
    const origin = new URL(appBaseUrl).origin;
    const player = new URL(`https://www.youtube.com/embed/${videoId}`);
    player.searchParams.set("rel", "0");
    player.searchParams.set("origin", origin);
    response
      .status(200)
      .setHeader("cache-control", "no-store")
      .setHeader("referrer-policy", "strict-origin-when-cross-origin")
      .setHeader(
        "content-security-policy",
        "default-src 'none'; frame-src https://www.youtube.com; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"
      )
      .type("html")
      .send(renderYouTubeToolPage(player.toString()));
  }

  @Get("/api/seb/access-code/:courseId/:quizId")
  accessCodeGet(): Record<string, unknown> {
    return apiError(405, serverMessage("server.seb.proofPostRequired"));
  }

  @Get("/seb/exit/session/:courseId/:quizId/:grant")
  async exitSessionPage(
    @Req() request: Request,
    @Res() response: Response,
    @Param("courseId") courseId: string,
    @Param("quizId") quizId: string,
    @Param("grant") grant: string
  ): Promise<void> {
    const context = await this.validatedExitGrant(courseId, quizId, grant);
    if (!context) {
      response
        .status(403)
        .setHeader("cache-control", "no-store")
        .send(
          renderFallbackHtml(
            serverMessage("server.page.exitUnavailableTitle"),
            serverMessage("server.page.exitUnavailableHtml")
          )
        );
      return;
    }
    diagnostics.record("exit.page_observed", { outcome: "observed" });
    const quitUrl = absoluteUrl(
      request,
      `/seb/exit/quit/${encodeURIComponent(courseId)}/${encodeURIComponent(context.grantContentId)}/${grant}`,
      this.config.getApplicationBaseUrl()
    );
    response
      .setHeader("cache-control", "private, no-store, max-age=0")
      .setHeader("referrer-policy", "no-referrer")
      .send(
        renderAppShell({
          title: serverMessage("server.seb.completedTitle"),
          view: "seb-exit",
          initialData: {
            courseId,
            quizId: context.grantContentId,
            quitUrl,
            legacyQuitUrl: quitUrl,
            manualQuitUrl: null,
            exitMode: "submitted"
          }
        })
      );
  }

  @Get("/seb/exit/:courseId/:quizId")
  async exitPage(
    @Req() request: Request,
    @Res() response: Response,
    @Param("courseId") courseId: string,
    @Param("quizId") quizId: string,
    @Query("userId") userId?: string,
    @Query("mode") mode?: string
  ): Promise<void> {
    const exitPageUrl = absoluteUrl(request, `/seb/exit/${courseId}/${quizId}`, this.config.getApplicationBaseUrl());
    response.send(
      renderAppShell({
        title: serverMessage("server.seb.completedTitle"),
        view: "seb-exit",
        initialData: {
          courseId,
          quizId,
          userId,
          exitPageUrl,
          quitUrl: null,
          legacyQuitUrl: null,
          manualQuitUrl: null,
          exitMode: mode || "manual"
        }
      })
    );
  }

  @Get(["/seb/exit/quit/:courseId/:quizId", "/seb/exit/manual/:courseId/:quizId"])
  quit(@Res() response: Response, @Param("courseId") _courseId: string, @Param("quizId") _quizId: string): void {
    response
      .status(410)
      .setHeader("cache-control", "no-store")
      .send(
        renderFallbackHtml(serverMessage("server.page.quitManualTitle"), serverMessage("server.page.quitManualHtml"))
      );
  }

  @Get("/seb/exit/quit/:courseId/:quizId/:grant")
  async quitWithGrant(
    @Res() response: Response,
    @Param("courseId") courseId: string,
    @Param("quizId") quizId: string,
    @Param("grant") grant: string
  ): Promise<void> {
    const context = await this.validatedExitGrant(courseId, quizId, grant);
    if (!context) {
      response
        .status(403)
        .setHeader("cache-control", "no-store")
        .send(
          renderFallbackHtml(
            serverMessage("server.page.exitUnavailableShortTitle"),
            serverMessage("server.page.exitUnavailableShortHtml")
          )
        );
      return;
    }
    diagnostics.record("exit.quit_requested", { outcome: "observed" });
    response
      .setHeader("cache-control", "no-store")
      .setHeader("referrer-policy", "no-referrer")
      .redirect(303, this.sebConfig.assessmentQuitUrl(courseId, context.configContentId, context.setting.accessCode!));
  }

  @Get("/seb/exit/complete/:courseId/:quizId/:token")
  async completeQuit(
    @Req() request: Request,
    @Res() response: Response,
    @Param("courseId") courseId: string,
    @Param("quizId") quizId: string,
    @Param("token") token: string
  ): Promise<void> {
    const contentId = canonicalSebConfigContentId(quizId);
    const grantContentId = normalizedPublicSebContentId(quizId);
    const setting = grantContentId ? await this.resolveSebSetting(courseId, grantContentId) : null;
    if (
      !contentId ||
      !setting?.sebRequired ||
      !setting.enabled ||
      !setting.accessCode ||
      setting.courseId !== courseId ||
      !this.sebConfig.matchesAssessmentQuitToken(courseId, contentId, setting.accessCode, token)
    ) {
      response
        .status(403)
        .setHeader("cache-control", "no-store")
        .send(
          renderFallbackHtml(
            serverMessage("server.page.exitUnavailableShortTitle"),
            serverMessage("server.page.exitUnavailableShortHtml")
          )
        );
      return;
    }
    const quitUrl = absoluteUrl(request, request.path, this.config.getApplicationBaseUrl());
    response
      .setHeader("cache-control", "no-store")
      .setHeader("x-seb-quit", "true")
      .setHeader("x-seb-exit", "submitted")
      .send(
        renderAppShell({
          title: serverMessage("server.seb.closingTitle"),
          view: "seb-quit",
          initialData: { courseId, quizId: contentId, quitUrl, legacyQuitUrl: quitUrl }
        })
      );
  }

  private async validatedExitGrant(
    courseId: string,
    quizId: string,
    grant: string
  ): Promise<{
    grantContentId: string;
    configContentId: string;
    setting: QuizSebSetting | ContentSebSetting;
  } | null> {
    const grantContentId = normalizedPublicSebContentId(quizId);
    const configContentId = canonicalSebConfigContentId(quizId);
    const setting = grantContentId ? await this.resolveSebSetting(courseId, grantContentId) : null;
    if (
      !grantContentId ||
      !configContentId ||
      !setting?.sebRequired ||
      !setting.enabled ||
      !setting.accessCode ||
      setting.courseId !== courseId ||
      !this.effectiveQuitPassword(setting)
    ) {
      return null;
    }
    return (await this.proofService.getExitGrant(grant, courseId, grantContentId))
      ? { grantContentId, configContentId, setting }
      : null;
  }

  private async handleSebLaunch(
    request: Request,
    response: Response,
    contentId: string,
    idToken?: string,
    state?: string
  ): Promise<void> {
    if (idToken) {
      if (!hasBoundedLtiValidationEnvelope(state, idToken)) {
        if (await this.redirectStaleSebLaunchToCanvas(response, contentId)) {
          return;
        }
        response
          .status(400)
          .send(
            renderFallbackHtml(
              serverMessage("server.page.invalidEnvelopeTitle"),
              serverMessage("server.page.invalidEnvelopeHtml")
            )
          );
        return;
      }
      if (
        !consumePublicBudget(request, "lti-token-validation", 1_200) ||
        !(await this.distributedAdmission.consumeLtiValidationIp(request))
      ) {
        response.status(429).setHeader("retry-after", "60").send(serverMessage("server.lti.launchRateLimit"));
        return;
      }
      try {
        const consumed = this.ltiState.peekState(state);
        const transactionCookieName = matchingLtiOidcBrowserTransactionCookie(request, consumed);
        if (!transactionCookieName) {
          throw new Error("LTI launch browser binding does not match the initiating login");
        }
        if (!(await this.distributedAdmission.consumeLtiStateValidationAttempt(state))) {
          response.status(429).setHeader("retry-after", "60").send(serverMessage("server.lti.launchRateLimit"));
          return;
        }
        const launchData = await this.ltiService.validateToken(idToken, consumed.nonce);
        if (
          consumed.issuer !== launchData.issuer ||
          (consumed.deploymentId && consumed.deploymentId !== launchData.deploymentId) ||
          consumed.targetLinkUri !== launchData.targetLinkUri
        ) {
          throw new Error("LTI launch does not match the initiating login");
        }
        await this.ltiState.claimState(state);
        clearLtiOidcBrowserTransactionCookie(response, transactionCookieName);
        await regenerateSession(request);
        request.session!.launchData = launchData;
        request.session!.verifiedLtiPrincipal = createVerifiedLtiPrincipal(launchData);
        request.session!.canvas_user_id = launchData.canvasUserId || launchData.userId;
        await this.canvasApi?.updateStoredIdentity?.(launchData.canvasUserId || launchData.userId, {
          displayName: launchData.fullName,
          email: launchData.email
        });
      } catch {
        if (await this.redirectStaleSebLaunchToCanvas(response, contentId)) {
          return;
        }
        response
          .status(400)
          .send(
            renderFallbackHtml(
              serverMessage("server.page.invalidAssessmentLaunchTitle"),
              serverMessage("server.page.invalidAssessmentLaunchHtml")
            )
          );
        return;
      }
    } else if (!verifiedLtiPrincipal(request) || !request.session?.launchData) {
      if (await this.redirectStaleSebLaunchToCanvas(response, contentId)) {
        return;
      }
      response
        .status(403)
        .send(
          renderFallbackHtml(
            serverMessage("server.page.assessmentLaunchRequiredTitle"),
            serverMessage("server.page.assessmentLaunchRequiredHtml")
          )
        );
      return;
    }

    const canonicalContentId = canonicalSebConfigContentId(contentId);
    if (!canonicalContentId) {
      response
        .status(404)
        .send(
          renderFallbackHtml(
            serverMessage("server.page.contentMissingTitle"),
            serverMessage("server.page.contentMissingHtml")
          )
        );
      return;
    }
    const resolved = await this.resolveContentForLaunch(canonicalContentId);
    if (!resolved) {
      response
        .status(404)
        .send(
          renderFallbackHtml(
            serverMessage("server.page.contentMissingTitle"),
            serverMessage("server.page.contentMissingHtml")
          )
        );
      return;
    }
    const principal = verifiedLtiPrincipal(request);
    if (!principal || resolved.content.courseId !== principal.courseId) {
      response
        .status(403)
        .send(
          renderFallbackHtml(
            serverMessage("server.page.forbiddenAssessmentTitle"),
            serverMessage("server.page.forbiddenAssessmentHtml")
          )
        );
      return;
    }
    const directLaunch = consumePendingSebLaunch(request, principal, resolved.content.courseId, canonicalContentId);
    if (!directLaunch && isDirectLtiLaunchReplay(request, this.config, resolved.content.courseId, canonicalContentId)) {
      setPrivateNoStoreResponseHeaders(response);
      response.redirect(303, this.canvasCourseHomeUrl(resolved.content.courseId));
      return;
    }
    if (!resolved.setting?.sebRequired || this.sebDetector.isRequestFromSeb(request, resolved.setting)) {
      response.redirect(resolved.launchTarget);
      return;
    }
    const resolvedCanonicalContentId = canonicalSebConfigContentId(resolved.content.id);
    if (!resolvedCanonicalContentId) {
      response
        .status(404)
        .send(
          renderFallbackHtml(
            serverMessage("server.page.contentMissingTitle"),
            serverMessage("server.page.contentMissingHtml")
          )
        );
      return;
    }
    if (directLaunch) {
      try {
        const target = await this.resolveLaunchTarget(principal, resolved.content.courseId, resolvedCanonicalContentId);
        if (!target) {
          response
            .status(409)
            .setHeader("cache-control", "no-store")
            .send(serverMessage("server.seb.notConfiguredShort"));
          return;
        }
        const launchAdmission = await this.contentCoordinator.authorizeLaunch(principal, target);
        const examBinding = await this.reserveExamGrant(
          request,
          principal,
          resolved.content.courseId,
          target.canonicalContentId
        );
        const grant = await this.configGrants.mintGrant(
          request,
          principal,
          resolved.content.courseId,
          target.canonicalContentId,
          target.settingsFingerprint,
          launchAdmission,
          target.nativeSnapshot,
          Boolean(target.setting.startPassword),
          ...(examBinding ? ([examBinding] as const) : [])
        );
        if (
          !(await this.finalizeCourseScopedGrant(
            resolved.content.courseId,
            target,
            () => this.configGrants.revokeGrant(grant),
            !launchAdmission
          ))
        ) {
          response
            .status(409)
            .setHeader("cache-control", "no-store")
            .send(serverMessage("server.seb.configChangedShort"));
          return;
        }
        request.session!.completedSebLaunch = {
          courseId: resolved.content.courseId,
          contentId: canonicalContentId,
          issuedAt: Date.now()
        };
        await saveSession(request);
        const configPath = sebConfigPath(resolved.content.courseId, target.canonicalContentId, grant);
        setPrivateNoStoreResponseHeaders(response);
        response.send(
          renderAppShell({
            title: serverMessage("server.seb.openingTitle"),
            view: "seb-launching",
            initialData: {
              sebLaunchUrl: sebSchemeUrl(request, configPath, this.config.getApplicationBaseUrl()),
              browserReturnUrl: this.canvasCourseHomeUrl(resolved.content.courseId),
              launchPurpose: "assessment",
              launchMode: target.setting.startPassword && !this.grantReuseSettings().enabled ? "download" : "protocol"
            }
          })
        );
        return;
      } catch (error) {
        if (error instanceof ExamReservationDenied) {
          response
            .status(409)
            .setHeader("cache-control", "no-store")
            .send(serverMessage("server.seb.exclusiveSessionDenied"));
          return;
        }
        if (error instanceof NativeApplicationPilotError) {
          response
            .status(409)
            .setHeader("cache-control", "no-store")
            .send(serverMessage("server.seb.nativePilotUnavailable"));
          return;
        }
        if (error instanceof SebConfigGrantRateLimitError) {
          response.status(429).setHeader("retry-after", "60").send(serverMessage("server.seb.configRateLimit"));
          return;
        }
        if (error instanceof AssessmentNotAvailableError) {
          logConfigGrantDenial(error.attemptId, error.reason, 409);
          response
            .status(409)
            .setHeader("cache-control", "no-store")
            .send(
              renderFallbackHtml(
                serverMessage("server.page.assessmentUnavailableTitle"),
                serverMessage("server.page.assessmentUnavailableHtml")
              )
            );
          return;
        }
        if (error instanceof CanvasApiAuthorizationError || error instanceof CanvasApiPermissionError) {
          logConfigGrantDenial(launchAttemptIdFromError(error), "canvas_authorization", 403);
          response
            .status(403)
            .setHeader("cache-control", "no-store")
            .send(
              renderFallbackHtml(
                serverMessage("server.page.reconnectTitle"),
                serverMessage("server.page.reconnectHtml")
              )
            );
          return;
        }
        if (error instanceof CanvasApiRequestError) {
          logConfigGrantDenial(launchAttemptIdFromError(error), "canvas_unverified", error.status);
          response
            .status(error.status === 429 ? 429 : 503)
            .setHeader("cache-control", "no-store")
            .send(
              renderFallbackHtml(
                serverMessage("server.page.availabilityTitle"),
                serverMessage("server.page.availabilityHtml")
              )
            );
          return;
        }
        throw error;
      }
    }
    const readinessRecommended = await this.studentReadinessRecommended(principal);
    response.send(
      renderAppShell({
        title: serverMessage("server.seb.requiredTitle"),
        view: "seb-download",
        initialData: {
          content: resolved.content,
          contentTitle: resolved.content.title,
          contentType: resolved.content.contentType,
          courseId: resolved.content.courseId,
          contentId: resolved.content.id,
          browserReturnUrl: this.canvasCourseHomeUrl(resolved.content.courseId),
          configGrantUrl: configGrantEndpoint(resolved.content.courseId, resolvedCanonicalContentId),
          configGrantToken: this.configGrantActionToken(request, principal),
          setupCheckLaunchUrl: sebSchemeUrl(request, "/seb/check/config.seb", this.config.getApplicationBaseUrl()),
          sessionReadinessUrl: "/api/seb/session-readiness",
          readinessRecommended
        }
      })
    );
  }

  private generateConfigForGrant(
    courseId: string,
    contentId: string,
    target: { setting: QuizSebSetting | ContentSebSetting; settingsFingerprint: string },
    canvasUserId: string,
    requiresSessionHandoff: boolean,
    launchAdmission?: import("../services/seb-config-grant.service.js").SebLaunchAdmission | null,
    exclusiveSession?: SebExamGrantBinding & { issuer: string }
  ): Promise<{ buffer: Buffer; handoffDocumentIds: string[] }> {
    return this.contentCoordinator.generateConfigForGrant(
      courseId,
      contentId,
      target,
      canvasUserId,
      requiresSessionHandoff,
      launchAdmission,
      ...(exclusiveSession ? ([exclusiveSession] as const) : [])
    );
  }

  private configGrantActionToken(request: Request, principal: VerifiedLtiPrincipal): string {
    if (!request.sessionID) {
      throw new Error("Session binding is required for SEB configuration grants");
    }
    return createSebConfigGrantActionToken(this.config, principal.canvasUserId, principal.courseId, {
      subject: principal.subject,
      deploymentId: principal.deploymentId,
      sessionId: request.sessionID
    });
  }

  private async renderConfigGrantPage(
    request: Request,
    response: Response,
    principal: VerifiedLtiPrincipal,
    courseId: string,
    contentId: string
  ): Promise<void> {
    const readinessRecommended = await this.studentReadinessRecommended(principal);
    setPrivateNoStoreResponseHeaders(response);
    response.send(
      renderAppShell({
        title: serverMessage("server.seb.requiredTitle"),
        view: "seb-download",
        initialData: {
          courseId,
          contentId,
          browserReturnUrl: this.canvasCourseHomeUrl(courseId),
          configGrantUrl: configGrantEndpoint(courseId, contentId),
          configGrantToken: this.configGrantActionToken(request, principal),
          setupCheckLaunchUrl: sebSchemeUrl(request, "/seb/check/config.seb", this.config.getApplicationBaseUrl()),
          sessionReadinessUrl: "/api/seb/session-readiness",
          readinessRecommended
        }
      })
    );
  }

  private async studentReadinessRecommended(principal: VerifiedLtiPrincipal): Promise<boolean> {
    if (!requiresStudentSessionHandoff(principal) || !this.canvasApi) {
      return false;
    }
    return !(await this.canvasApi.hasDismissedStudentReadinessPrompt(principal.canvasUserId));
  }

  private async createAccessProofForCurrentCourseState(
    request: Request,
    courseId: string,
    normalizedContentId: string,
    body?: { configKeyHash?: string; url?: string }
  ): Promise<Record<string, unknown>> {
    const canonicalContentId = canonicalSebConfigContentId(normalizedContentId);
    const pilot = this.usesNativeApplicationPilot(courseId);
    const validBodyUrl = !!body?.url && isExpectedQuizUrl(this.config, body.url, courseId, normalizedContentId);
    let reference: NativeApplicationGrantReference | undefined;
    let snapshot: NativeApplicationSnapshot | undefined;
    if (pilot && canonicalContentId) {
      const stored =
        validBodyUrl && this.sessionHandoff
          ? await this.sessionHandoff.findNativeConfigProofReference(
              courseId,
              canonicalContentId,
              body?.configKeyHash,
              body?.url
            )
          : null;
      if (!stored)
        return apiError(403, serverMessage("server.seb.invalidConfigProof"), {
          error_code: "INVALID_SEB_CONFIG_PROOF"
        });
      reference = stored;
      snapshot = await this.recoverNativeSnapshot(courseId, canonicalContentId, reference);
    }
    const target = canonicalContentId
      ? await this.resolveCurrentConfiguredTarget(courseId, canonicalContentId, snapshot)
      : null;
    const setting = target?.setting || null;
    if (
      !target ||
      !setting ||
      !setting.sebRequired ||
      !setting.enabled ||
      !setting.accessCode ||
      !this.effectiveQuitPassword(setting) ||
      (setting.startPassword && !setting.configKeySalt) ||
      !canonicalContentId
    ) {
      return apiError(404, serverMessage("server.quiz.settingMissing"));
    }
    // Pilot learners must prove the exact delegated configuration, not a
    // reusable static Config Key (which may equal the pre-pilot Zoom config).
    const expectedConfigKey = pilot ? null : await this.currentConfigKey(courseId, normalizedContentId, setting);
    const staticValid =
      expectedConfigKey !== null &&
      ((validBodyUrl &&
        this.configKey.validateConfigKeyHashForUrl(body?.configKeyHash, body?.url, expectedConfigKey)) ||
        this.configKey.validateConfigKeyHash(request, expectedConfigKey));
    const handoffContext =
      validBodyUrl && this.sessionHandoff
        ? typeof this.sessionHandoff.resolveConfigProofContext === "function"
          ? await this.sessionHandoff.resolveConfigProofContext(
              courseId,
              canonicalContentId,
              target.settingsFingerprint,
              body?.configKeyHash,
              body?.url,
              ...(reference ? ([reference] as const) : [])
            )
          : pilot
            ? null
            : {
                configKey: await this.sessionHandoff.resolveConfigKey(
                  courseId,
                  canonicalContentId,
                  target.settingsFingerprint,
                  body?.configKeyHash,
                  body?.url
                ),
                launchAdmission: null,
                launchAdmissionRequired: false,
                exclusiveSession: undefined
              }
        : null;
    const sessionSettings = this.config.value.seb.examSession;
    const exclusiveSession = sessionSettings?.enabled ? handoffContext?.exclusiveSession : undefined;
    const configKey = sessionSettings?.enabled
      ? handoffContext?.configKey || null
      : staticValid
        ? expectedConfigKey
        : handoffContext?.configKey || null;
    if (!configKey || (pilot && (!handoffContext?.launchAdmissionRequired || !handoffContext.launchAdmission))) {
      diagnostics.record("proof.validation", {
        outcome: "failed",
        reasonCode: "SEB_CONFIG_PROOF_MISMATCH",
        courseId,
        contentId: normalizedContentId
      });
      console.warn(
        "SEB access proof rejected",
        JSON.stringify({
          courseId,
          quizId: normalizedContentId,
          hasBodyProof: !!body?.configKeyHash,
          hasHeaderProof: !!firstHeader(request, [
            "x-safeexambrowser-configkeyhash",
            "x-seb-config-key-hash",
            "x-config-key-hash",
            "x-safeexambrowser-requesthash"
          ]),
          canvasUrl: !!body?.url && isConfiguredCanvasUrl(this.config, body.url),
          quizUrl: validBodyUrl,
          sebUserAgent: /SafeExamBrowser|SEB\/|SEB;/iu.test(request.header("user-agent") || "")
        })
      );
      return apiError(403, serverMessage("server.seb.invalidConfigProof"), { error_code: "INVALID_SEB_CONFIG_PROOF" });
    }
    const learnerAdmission = handoffContext?.launchAdmission || null;
    if (learnerAdmission)
      diagnostics.bind({
        attemptId: learnerAdmission.attemptId,
        flowId: learnerAdmission.diagnosticsFlowId || diagnostics.current()?.flowId,
        subjectKey: learnerAdmission.diagnosticsSubjectKey,
        courseId,
        contentId: normalizedContentId
      });
    if (handoffContext?.launchAdmissionRequired && !learnerAdmission) {
      return apiError(403, serverMessage("server.seb.availabilityExpired"), {
        error_code: "CANVAS_LAUNCH_ADMISSION_EXPIRED"
      });
    }
    if (!learnerAdmission && !(await this.assessments.isAssessmentAvailableForLearner(courseId, canonicalContentId))) {
      return apiError(409, serverMessage("server.seb.availabilityNoLongerVerified"), {
        error_code: "ASSESSMENT_NOT_AVAILABLE"
      });
    }
    if (sessionSettings?.enabled) {
      const allowed =
        exclusiveSession && this.examSessions
          ? await this.examSessions
              .validateGrantBinding(
                request,
                {
                  canvasIssuer: exclusiveSession.issuer,
                  canvasUserId: exclusiveSession.canvasUserId,
                  courseId,
                  contentId: canonicalContentId
                },
                exclusiveSession.credentialHash,
                sessionSettings.ipPolicy,
                exclusiveSession.sessionId
              )
              .then((result) => result.allowed)
              .catch(() => false)
          : false;
      if (!allowed) {
        return apiError(403, serverMessage("server.seb.exclusiveSessionDenied"), {
          error_code: "SEB_EXCLUSIVE_SESSION_DENIED"
        });
      }
    }
    const proofToken = await this.proofService.mintProof(
      courseId,
      normalizedContentId,
      proofGenerationDigest(courseId, normalizedContentId, configKey, setting.accessCode),
      target.settingsFingerprint,
      learnerAdmission,
      reference,
      exclusiveSession
    );
    if (
      !(await this.finalizeCourseScopedGrant(
        courseId,
        target,
        () => this.proofService.revokeProof(proofToken),
        !learnerAdmission
      ))
    ) {
      return apiError(409, serverMessage("server.seb.proofSettingsChanged"), {
        error_code: "SEB_CONFIGURATION_UNAVAILABLE"
      });
    }
    diagnostics.record("proof.minted", { outcome: "succeeded" });
    console.info(
      JSON.stringify({
        event: "seb_access_proof_minted",
        ...(learnerAdmission ? { attemptId: learnerAdmission.attemptId } : {})
      })
    );
    return {
      success: true,
      proofToken,
      diagnosticsToken: learnerAdmission ? diagnostics.browserToken(learnerAdmission.attemptId) : undefined,
      expiresInSeconds: this.proofService.getTokenTtlSeconds(learnerAdmission)
    };
  }

  private async releaseAccessCodeForCurrentCourseState(
    courseId: string,
    normalizedContentId: string,
    proofToken: string,
    request: Request
  ): Promise<Record<string, unknown>> {
    const canonicalContentId = canonicalSebConfigContentId(normalizedContentId);
    let reference: NativeApplicationGrantReference | undefined;
    let snapshot: NativeApplicationSnapshot | undefined;
    if (this.usesNativeApplicationPilot(courseId) && canonicalContentId) {
      const stored = await this.proofService.getNativeProofReference(proofToken, courseId, normalizedContentId);
      if (!stored) return apiError(403, serverMessage("server.seb.invalidAccessProof"));
      reference = stored;
      snapshot = await this.recoverNativeSnapshot(courseId, canonicalContentId, reference);
    }
    const target = canonicalContentId
      ? await this.resolveCurrentConfiguredTarget(courseId, canonicalContentId, snapshot)
      : null;
    const setting = target?.setting || null;
    if (
      !target ||
      !setting ||
      setting.courseId !== courseId ||
      !this.effectiveQuitPassword(setting) ||
      (setting.startPassword && !setting.configKeySalt) ||
      !canonicalContentId
    ) {
      return apiError(404, serverMessage("server.quiz.settingMissing"));
    }
    if (!setting.sebRequired || !setting.enabled) {
      return { success: false, message: serverMessage("server.seb.notRequired") };
    }
    if (!setting.accessCode) {
      return { success: false, message: serverMessage("server.seb.codeMissing") };
    }
    const proof = await this.proofService.consumeProofContext(
      proofToken,
      courseId,
      normalizedContentId,
      target.settingsFingerprint,
      ...(reference ? ([reference] as const) : [])
    );
    if (!proof) {
      return apiError(403, serverMessage("server.seb.invalidAccessProof"));
    }
    const sessionSettings = this.config.value.seb.examSession;
    if (sessionSettings?.enabled) {
      const binding = proof.exclusiveSession;
      let allowed = false;
      if (binding && this.examSessions) {
        try {
          const result = await this.examSessions.validateGrantBinding(
            request,
            {
              canvasIssuer: binding.issuer,
              canvasUserId: binding.canvasUserId,
              courseId,
              contentId: canonicalContentId
            },
            binding.credentialHash,
            sessionSettings.ipPolicy,
            binding.sessionId
          );
          allowed = result.allowed;
        } catch {
          allowed = false;
        }
      }
      if (!allowed) {
        return apiError(403, serverMessage("server.seb.exclusiveSessionDenied"), {
          error_code: "SEB_EXCLUSIVE_SESSION_DENIED"
        });
      }
    }
    if (proof.launchAdmission)
      diagnostics.bind({
        attemptId: proof.attemptId || undefined,
        flowId: proof.launchAdmission.diagnosticsFlowId || diagnostics.current()?.flowId,
        subjectKey: proof.launchAdmission.diagnosticsSubjectKey,
        courseId,
        contentId: normalizedContentId
      });
    const exitGrant = await this.proofService.mintExitGrant(courseId, normalizedContentId, proof.generationDigest);
    if (
      !(await this.finalizeCourseScopedGrant(
        courseId,
        target,
        () => this.proofService.revokeExitGrant(exitGrant),
        !proof.launchAdmission
      ))
    ) {
      return apiError(409, serverMessage("server.seb.releaseSettingsChanged"), {
        error_code: "SEB_CONFIGURATION_UNAVAILABLE"
      });
    }
    diagnostics.record("access_code.released", { outcome: "succeeded" });
    console.info(
      JSON.stringify({
        event: "seb_access_code_released",
        ...(proof.attemptId ? { attemptId: proof.attemptId } : {}),
        contentType: parseNewQuizContentId(normalizedContentId) ? "NEW_QUIZ" : "CLASSIC_QUIZ"
      })
    );
    return {
      success: true,
      accessCode: setting.accessCode,
      diagnosticsToken: proof.attemptId ? diagnostics.browserToken(proof.attemptId) : undefined,
      exitGrant,
      exitGrantExpiresInSeconds: this.proofService.getExitGrantTtlSeconds(),
      tools: [
        ...this.examToolPayloads(setting.externalTools),
        ...urlRuleShortcutPayloads(
          setting.urlRules,
          snapshot
            ? snapshot.hasApplication(courseId, canonicalContentId, "zoom-workplace")
            : !this.usesNativeApplicationPilot(courseId)
        )
      ]
    };
  }

  private usesNativeApplicationPilot(courseId: string): boolean {
    return isNativeApplicationPilotCourse(this.config.value?.seb, courseId);
  }

  private nativeLaunchDependencies() {
    if (!this.repositories || !this.canvasApi) throw new NativeApplicationPilotError();
    return {
      connections: this.repositories.value.adminCourseConnections,
      canvas: this.canvasApi,
      assessments: this.assessments,
      catalog: new NativeApplicationCatalog(this.repositories.value.nativeApplications)
    };
  }

  private async resolveLaunchTarget(
    principal: VerifiedLtiPrincipal,
    courseId: string,
    contentId: string
  ): Promise<SebConfigGrantTarget | null> {
    const target = await this.resolveCurrentConfiguredTarget(courseId, contentId);
    if (!target || !this.usesNativeApplicationPilot(courseId)) return target;
    // A pilot launch is always a delegated learner launch. No static-key or
    // teacher-preview route can issue a reusable pilot configuration.
    if (!requiresStudentSessionHandoff(principal) || principal.contextType === "account")
      throw new NativeApplicationPilotError();
    try {
      const snapshot = await resolveNativeApplicationLaunchSnapshot(
        this.nativeLaunchDependencies(),
        principal,
        courseId,
        target.canonicalContentId
      );
      return await this.resolveCurrentConfiguredTarget(courseId, target.canonicalContentId, snapshot);
    } catch (error) {
      throw new NativeApplicationPilotError(error);
    }
  }

  private async recoverNativeSnapshot(
    courseId: string,
    contentId: string,
    reference: NativeApplicationGrantReference
  ): Promise<NativeApplicationSnapshot> {
    if (!this.usesNativeApplicationPilot(courseId)) throw new NativeApplicationPilotError();
    try {
      return await recoverNativeApplicationGrantSnapshot(
        this.nativeLaunchDependencies(),
        courseId,
        contentId,
        reference
      );
    } catch (error) {
      throw new NativeApplicationPilotError(error);
    }
  }

  private resolveCurrentConfigGrantTarget(
    courseId: string,
    contentId: string,
    snapshot?: NativeApplicationSnapshot
  ): Promise<SebConfigGrantTarget | null> {
    return this.contentCoordinator.resolveCurrentConfigGrantTarget(
      courseId,
      contentId,
      ...(snapshot ? ([snapshot] as const) : [])
    );
  }

  private resolveCurrentConfiguredTarget(
    courseId: string,
    contentId: string,
    snapshot?: NativeApplicationSnapshot
  ): Promise<SebConfigGrantTarget | null> {
    return this.contentCoordinator.resolveCurrentConfiguredTarget(
      courseId,
      contentId,
      ...(snapshot ? ([snapshot] as const) : [])
    );
  }

  resolveConfigGrantTarget(courseId: string, contentId: string): Promise<SebConfigGrantTarget | null> {
    return this.contentCoordinator.resolveConfigGrantTarget(courseId, contentId);
  }

  private finalizeCourseScopedGrant(
    courseId: string,
    target: SebConfigGrantTarget,
    revoke: () => Promise<void>,
    requireCanvasAvailability = true
  ): Promise<SebConfigGrantTarget | null> {
    const reference = target.nativeSnapshot?.grantReferenceFor(courseId, target.canonicalContentId);
    return this.contentCoordinator.finalizeCourseScopedGrant(
      courseId,
      target,
      revoke,
      requireCanvasAvailability,
      ...(reference
        ? ([() => this.recoverNativeSnapshot(courseId, target.canonicalContentId, reference)] as const)
        : [])
    );
  }

  private isSebRequirementConfigured(courseId: string, contentId: string): Promise<boolean> {
    return this.contentCoordinator.isSebRequirementConfigured(courseId, contentId);
  }

  private async globalReadinessDiagnostic(sebRequired: boolean, courseId: string, contentId: string): Promise<boolean> {
    if (!sebRequired) return false;
    try {
      return await this.assessments.isAssessmentAvailableForLearner(courseId, contentId);
    } catch {
      console.warn(JSON.stringify({ event: "seb_global_readiness_diagnostic_unavailable" }));
      return false;
    }
  }

  private cachedSebRequirementStatus(courseId: string, contentId: string): Promise<SebRequirementStatus> | null {
    return this.contentCoordinator.cachedSebRequirementStatus(courseId, contentId);
  }

  private cacheSebRequirementStatus(
    courseId: string,
    contentId: string,
    load: () => Promise<SebRequirementStatus>
  ): Promise<SebRequirementStatus> {
    return this.contentCoordinator.cacheSebRequirementStatus(courseId, contentId, load);
  }

  private canvasCourseHomeUrl(courseId: string): string {
    return this.contentCoordinator.canvasCourseHomeUrl(courseId);
  }

  private applicationBaseUrl(): string {
    return this.contentCoordinator.applicationBaseUrl();
  }

  private async reserveExamGrant(
    request: Request,
    principal: VerifiedLtiPrincipal,
    courseId: string,
    contentId: string
  ): Promise<SebExamGrantBinding | undefined> {
    const settings = this.config.value.seb.examSession;
    if (!settings?.enabled || !requiresStudentSessionHandoff(principal)) return undefined;
    if (!this.examSessions || !request.session || !request.sessionID || !this.config.value.security.sessionSecret) {
      throw new Error("Exclusive SEB session infrastructure unavailable");
    }
    const key = { canvasIssuer: principal.issuer, canvasUserId: principal.canvasUserId, courseId, contentId };
    const credential = createHmac("sha256", this.config.value.security.sessionSecret)
      .update(JSON.stringify(["seb-exclusive-session-v1", request.sessionID, key]))
      .digest("base64url");
    let result = await this.examSessions.reserve(request, key, credential, settings.ipPolicy);
    // Reconcile only on a conflicting launch, using learner-scoped Canvas evidence.
    // A failed read or ambiguous attempt never releases the existing reservation.
    if (
      !result.allowed &&
      result.reason === "DUPLICATE_SESSION" &&
      /^[1-9][0-9]*$/u.test(contentId) &&
      this.canvasApi
    ) {
      const canvasApi = this.canvasApi;
      const reconciled = await this.examSessions
        .reconcileAttempt(key, () => canvasApi.getClassicQuizAttempt(courseId, contentId, principal.canvasUserId))
        .catch(() => false);
      if (reconciled) result = await this.examSessions.reserve(request, key, credential, settings.ipPolicy);
    }
    if (!result.allowed) throw new ExamReservationDenied(result.reason);
    return { sessionId: result.sessionId, credentialHash: this.examSessions.hashCredential(credential) };
  }

  private async authorizeExclusiveHandoff(
    request: Request,
    record: import("../services/seb-session-handoff.service.js").SebCanvasSessionStart,
    activate: boolean
  ): Promise<boolean> {
    const settings = this.config.value.seb.examSession;
    if (!settings?.enabled) return true;
    const binding = record.exclusiveSession;
    if (!this.examSessions || !binding) return false;
    const key = {
      canvasIssuer: binding.issuer,
      canvasUserId: record.canvasUserId,
      courseId: record.courseId,
      contentId: record.contentId
    };
    try {
      const result = activate
        ? await this.examSessions.activateGrantBinding(
            request,
            key,
            binding.credentialHash,
            settings.ipPolicy,
            binding.sessionId
          )
        : await this.examSessions.validateGrantBinding(
            request,
            key,
            binding.credentialHash,
            settings.ipPolicy,
            binding.sessionId
          );
      return result.allowed;
    } catch {
      return false;
    }
  }

  private async authorizeExclusiveDownload(request: Request, grant: ConsumedSebConfigGrant): Promise<boolean> {
    const settings = this.config.value.seb.examSession;
    if (!settings?.enabled || !grant.requiresSessionHandoff) return true;
    if (!this.examSessions || !grant.examSessionBinding) return false;
    try {
      const result = await this.examSessions.validateGrantBinding(
        request,
        {
          canvasIssuer: grant.issuer,
          canvasUserId: grant.canvasUserId,
          courseId: grant.courseId,
          contentId: grant.contentId
        },
        grant.examSessionBinding.credentialHash,
        settings.ipPolicy,
        grant.examSessionBinding.sessionId
      );
      return result.allowed;
    } catch {
      return false;
    }
  }

  private grantReuseSettings() {
    return (
      this.config.value.seb.configGrantReuse || {
        enabled: false,
        ttlSeconds: 120,
        maxDownloads: 5
      }
    );
  }

  private examToolPayloads(tools?: ExternalToolConfig[] | null): Array<{ id: string; label: string; url: string }> {
    return this.contentCoordinator.examToolPayloads(tools);
  }

  private redirectStaleSebLaunchToCanvas(response: Response, contentId: string): Promise<boolean> {
    return this.contentCoordinator.redirectStaleSebLaunchToCanvas(response, contentId);
  }

  private effectiveQuitPassword(setting: QuizSebSetting | ContentSebSetting): string | null {
    return this.contentCoordinator.effectiveQuitPassword(setting);
  }

  private generateSetupCheckConfig(): Buffer {
    return this.contentCoordinator.generateSetupCheckConfig();
  }

  private currentSetupCheckConfigKey(): string {
    return this.contentCoordinator.currentSetupCheckConfigKey();
  }

  private currentConfigKey(
    courseId: string,
    contentId: string,
    setting: QuizSebSetting | ContentSebSetting
  ): Promise<string> {
    return this.contentCoordinator.currentConfigKey(courseId, contentId, setting);
  }

  private resolveContentForLaunch(contentId: string): Promise<{
    content: SebLaunchContentView;
    setting: QuizSebSetting | ContentSebSetting | null;
    launchTarget: string;
  } | null> {
    return this.contentCoordinator.resolveContentForLaunch(contentId);
  }

  private resolveSebSetting(courseId: string, quizId: string): Promise<(QuizSebSetting | ContentSebSetting) | null> {
    return this.contentCoordinator.resolveSebSetting(courseId, quizId);
  }
}

class NativeApplicationPilotError extends Error {
  constructor(cause?: unknown) {
    super("Institutional application policy could not be verified", { cause });
  }
}

function launchAttemptIdFromError(error: unknown): string | undefined {
  if (!error || typeof error !== "object") return undefined;
  const attemptId = (error as { launchAttemptId?: unknown }).launchAttemptId;
  return typeof attemptId === "string" ? attemptId : undefined;
}

function logConfigGrantDenial(attemptId: string | undefined, reason: string, status: number): void {
  diagnostics.record("configuration.denied", {
    attemptId,
    outcome: "failed",
    reasonCode: reason.toUpperCase(),
    status
  });
  console.warn(
    JSON.stringify({
      event: "seb_config_grant_denied",
      ...(attemptId ? { attemptId } : {}),
      reason,
      status
    })
  );
}

class ExamReservationDenied extends Error {
  constructor(readonly reason: "DUPLICATE_SESSION" | "IP_CHANGE" | "SESSION_NOT_FOUND") {
    super("Exclusive SEB session denied");
  }
}
