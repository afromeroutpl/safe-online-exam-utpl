import { createHash, createHmac, randomBytes } from "node:crypto";
import { constantTimeStringEqual as safeEqual } from "../security/constant-time.js";
import { Injectable } from "@nestjs/common";
import type { Request } from "express";
import type { ContentSebSetting, QuizSebSetting } from "../../shared/models.js";
import { classicQuizContentId, extractClassicQuizId, parseNewQuizContentId } from "../../shared/models.js";
import { RepositoryProvider } from "../data/repositories.js";
import type { TransientStateRecord } from "../data/repository-contracts.js";
import { DistributedAdmissionService } from "../security/distributed-admission.js";
import {
  isVerifiedInstructor,
  isVerifiedStudent,
  type VerifiedLtiPrincipal
} from "../security/verified-lti-principal.js";
import type { NativeApplicationGrantReference, NativeApplicationSnapshot } from "./native-application-snapshot.js";
import { sebConfigFingerprint } from "./seb-setting-fingerprint.js";

const GRANT_TTL_SECONDS = 120;
const BROWSER_LAUNCH_HANDOFF_TTL_SECONDS = 120;
const PRINCIPAL_GRANT_LIMIT_PER_MINUTE = 60;
const IP_GRANT_LIMIT_PER_MINUTE = 1_200;

export type SebBrowserLaunchPurpose = "assessment" | "setup-check" | "student-list";
export type SebBrowserLaunchMode = "protocol" | "download";

export interface SebBrowserLaunchHandoff extends Record<string, unknown> {
  sebLaunchUrl: string;
  browserReturnUrl: string;
  launchPurpose: SebBrowserLaunchPurpose;
  launchMode?: SebBrowserLaunchMode;
}

export interface SebExamGrantBinding {
  sessionId: string;
  credentialHash: string;
}

export function isExamGrantBinding(value: unknown): value is SebExamGrantBinding {
  if (!value || typeof value !== "object") return false;
  const binding = value as Partial<SebExamGrantBinding>;
  return (
    typeof binding.sessionId === "string" &&
    /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/iu.test(binding.sessionId) &&
    typeof binding.credentialHash === "string" &&
    /^[a-f0-9]{64}$/u.test(binding.credentialHash)
  );
}

export interface ConsumedSebConfigGrant {
  examSessionBinding?: SebExamGrantBinding;
  issuer: string;
  subject: string;
  deploymentId: string;
  canvasUserId: string;
  courseId: string;
  contentId: string;
  settingsFingerprint: string;
  requiresSessionHandoff: boolean;
  launchAdmission: SebLaunchAdmission | null;
  launchAdmissionRequired: boolean;
  launchAttemptId: string | null;
  nativePolicyReference?: NativeApplicationGrantReference;
}

export interface SebConfigGrantReuseSettings {
  enabled: boolean;
  ttlSeconds: number;
  maxDownloads: number;
}

export interface SebConfigGrantDownloadAcquisition {
  grant: ConsumedSebConfigGrant;
  preparedConfigBytes?: Buffer;
  preparedHandoffDocumentIds?: string[];
  preparationToken?: string;
}

export interface SebLaunchAdmission {
  diagnosticsFlowId?: string;
  diagnosticsSubjectKey?: string;
  attemptId: string;
  digest: string;
  method: "learner_canvas";
  checkedAt: string;
  expiresAt: string;
}

export function isCurrentLaunchAdmission(value: unknown): value is SebLaunchAdmission {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const admission = value as Record<string, unknown>;
  const expiresAt = typeof admission.expiresAt === "string" ? Date.parse(admission.expiresAt) : Number.NaN;
  return (
    typeof admission.attemptId === "string" &&
    /^[0-9a-f-]{36}$/iu.test(admission.attemptId) &&
    typeof admission.digest === "string" &&
    /^[A-Za-z0-9_-]{43}$/u.test(admission.digest) &&
    admission.method === "learner_canvas" &&
    typeof admission.checkedAt === "string" &&
    Number.isFinite(Date.parse(admission.checkedAt)) &&
    Number.isFinite(expiresAt) &&
    expiresAt > Date.now()
  );
}

export class SebConfigGrantRateLimitError extends Error {
  constructor() {
    super("Too many SEB configuration grant requests");
    this.name = "SebConfigGrantRateLimitError";
  }
}

@Injectable()
export class SebConfigGrantService {
  constructor(
    private readonly repositories: RepositoryProvider,
    private readonly admission: DistributedAdmissionService
  ) {}

  async mintGrant(
    request: Request,
    principal: VerifiedLtiPrincipal,
    courseId: string,
    contentId: string,
    settingsFingerprint: string,
    launchAdmission?: SebLaunchAdmission | null,
    nativeSnapshot?: NativeApplicationSnapshot,
    configGrantReuseEligible = false,
    examSessionBinding?: SebExamGrantBinding
  ): Promise<string> {
    const canonicalContentId = canonicalSebConfigContentId(contentId);
    if (
      !canonicalContentId ||
      principal.courseId !== courseId ||
      !principal.issuer ||
      !principal.deploymentId ||
      !principal.subject ||
      !settingsFingerprint
    ) {
      throw new Error("Verified LTI principal does not match this SEB configuration");
    }
    if (
      examSessionBinding !== undefined &&
      (!isExamGrantBinding(examSessionBinding) || !isVerifiedStudent(principal) || isVerifiedInstructor(principal))
    ) {
      throw new Error("Invalid exclusive SEB session binding");
    }
    const nativePolicyReference = nativeSnapshot?.grantReferenceFor(courseId, canonicalContentId);
    if (
      nativePolicyReference &&
      (!isNativePolicyReference(nativePolicyReference) ||
        principal.custom.canvas_root_account_id !== nativePolicyReference.rootAccountId)
    ) {
      throw new Error("Native application grant root mismatch");
    }
    const principalIdentity = `${principal.issuer}\0${principal.deploymentId}\0${principal.subject}`;
    const [principalAllowed, ipAllowed] = await Promise.all([
      this.admission.consume("seb-config-grant-principal", principalIdentity, PRINCIPAL_GRANT_LIMIT_PER_MINUTE),
      this.admission.consumeRequestIp(request, "seb-config-grant-ip", IP_GRANT_LIMIT_PER_MINUTE)
    ]);
    if (!principalAllowed || !ipAllowed) {
      throw new SebConfigGrantRateLimitError();
    }

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const token = randomBytes(32).toString("base64url");
      const claimed = await this.repositories.value.transientStates.claim(grantDocumentId(token), {
        kind: "seb-config-grant",
        version: 1,
        audience: "seb-config-download",
        action: "download",
        issuer: principal.issuer,
        deploymentId: principal.deploymentId,
        subject: principal.subject,
        canvasUserId: principal.canvasUserId,
        courseId,
        contentId: canonicalContentId,
        settingsFingerprint,
        ...(nativePolicyReference ? { nativePolicyReference } : {}),
        launchAdmissionRequired: !!launchAdmission,
        ...(launchAdmission ? { launchAdmission } : {}),
        requiresSessionHandoff: isVerifiedStudent(principal) && !isVerifiedInstructor(principal),
        configGrantReuseEligible,
        ...(examSessionBinding ? { examSessionBinding } : {}),
        expiresAt: new Date(Date.now() + GRANT_TTL_SECONDS * 1000)
      });
      if (claimed) {
        return token;
      }
    }
    throw new Error("Unable to mint a unique SEB configuration grant");
  }

  async revokeGrant(token: string): Promise<void> {
    if (/^[A-Za-z0-9_-]{43}$/u.test(token)) {
      await this.repositories.value.transientStates.delete(grantDocumentId(token));
    }
  }

  async mintBrowserLaunchHandoff(handoff: SebBrowserLaunchHandoff): Promise<string> {
    if (!isValidBrowserLaunchHandoff(handoff)) {
      throw new Error("Invalid SEB browser launch handoff");
    }
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const token = randomBytes(32).toString("base64url");
      const claimed = await this.repositories.value.transientStates.claim(browserLaunchHandoffDocumentId(token), {
        kind: "seb-browser-launch-handoff",
        version: 1,
        audience: "seb-browser-launch",
        action: "open",
        ...handoff,
        expiresAt: new Date(Date.now() + BROWSER_LAUNCH_HANDOFF_TTL_SECONDS * 1000)
      });
      if (claimed) {
        return token;
      }
    }
    throw new Error("Unable to mint a unique SEB browser launch handoff");
  }

  async consumeBrowserLaunchHandoff(token: string | undefined | null): Promise<SebBrowserLaunchHandoff | null> {
    if (!token || !/^[A-Za-z0-9_-]{43}$/u.test(token)) {
      return null;
    }
    const record = await this.repositories.value.transientStates.consume(browserLaunchHandoffDocumentId(token));
    if (!isBrowserLaunchHandoffRecord(record)) {
      return null;
    }
    return {
      sebLaunchUrl: record.sebLaunchUrl,
      browserReturnUrl: record.browserReturnUrl,
      launchPurpose: record.launchPurpose,
      ...(record.launchMode === "download" || record.launchMode === "protocol" ? { launchMode: record.launchMode } : {})
    };
  }

  async getBrowserLaunchHandoffReturnUrl(token: string | undefined | null): Promise<string | null> {
    if (!token || !/^[A-Za-z0-9_-]{43}$/u.test(token)) {
      return null;
    }
    const record = await this.repositories.value.transientStates.get(browserLaunchHandoffDocumentId(token));
    return isBrowserLaunchHandoffRecord(record) ? record.browserReturnUrl : null;
  }

  async consumeGrant(
    token: string | undefined | null,
    courseId: string,
    contentId: string
  ): Promise<ConsumedSebConfigGrant | null> {
    const canonicalContentId = canonicalSebConfigContentId(contentId);
    if (!canonicalContentId || !token || !/^[A-Za-z0-9_-]{43}$/u.test(token)) {
      return null;
    }
    const record = await this.repositories.value.transientStates.consume(grantDocumentId(token));
    if (!isConfigGrantRecord(record)) {
      return null;
    }
    if (!safeEqual(record.courseId, courseId) || !safeEqual(record.contentId, canonicalContentId)) {
      return null;
    }
    return consumedGrantFromRecord(record);
  }

  async acquireGrantForDownload(
    token: string | undefined | null,
    courseId: string,
    contentId: string,
    reuse: SebConfigGrantReuseSettings
  ): Promise<SebConfigGrantDownloadAcquisition | null> {
    const canonicalContentId = canonicalSebConfigContentId(contentId);
    if (!canonicalContentId || !token || !/^[A-Za-z0-9_-]{43}$/u.test(token)) return null;
    if (!reuse.enabled) {
      const grant = await this.consumeGrant(token, courseId, canonicalContentId);
      return grant ? { grant } : null;
    }
    const existing = await this.repositories.value.transientStates.get(grantDocumentId(token));
    if (isConfigGrantRecord(existing) && existing.configGrantReuseEligible !== true) {
      const grant = await this.consumeGrant(token, courseId, canonicalContentId);
      return grant ? { grant } : null;
    }

    for (let attempt = 0; attempt < 60; attempt += 1) {
      const preparationToken = randomBytes(16).toString("base64url");
      const updated = await this.repositories.value.transientStates.update(grantDocumentId(token), (current) => {
        if (!isConfigGrantRecord(current) || !isReusableGrant(current, courseId, canonicalContentId, reuse))
          return null;
        const now = Date.now();
        const reuseExpiresAt = current.reuseExpiresAt ? new Date(current.reuseExpiresAt).getTime() : NaN;
        const effectiveExpiry = Math.min(new Date(current.expiresAt).getTime(), reuseExpiresAt || Infinity);
        if (!Number.isFinite(effectiveExpiry) || effectiveExpiry <= now) return null;
        const maxDownloads = Number.isSafeInteger(current.maxDownloads) ? current.maxDownloads : reuse.maxDownloads;
        const downloadCount = Number.isSafeInteger(current.downloadCount) ? current.downloadCount : 0;
        if (downloadCount >= maxDownloads) return null;

        const preparationState = current.preparationState;
        const leaseExpiresAt = current.preparationLeaseExpiresAt
          ? new Date(current.preparationLeaseExpiresAt).getTime()
          : NaN;
        if (current.preparedConfigBytes) {
          return {
            ...current,
            downloadCount: downloadCount + 1,
            maxDownloads,
            preparationState: "ready"
          };
        }
        if (preparationState === "preparing" && Number.isFinite(leaseExpiresAt) && leaseExpiresAt > now) {
          return current;
        }
        return {
          ...current,
          reuseStartedAt: current.reuseStartedAt || new Date(now).toISOString(),
          reuseExpiresAt: current.reuseExpiresAt || new Date(now + reuse.ttlSeconds * 1000).toISOString(),
          downloadCount: downloadCount + 1,
          maxDownloads,
          preparationState: "preparing",
          preparationOwner: preparationToken,
          preparationLeaseExpiresAt: new Date(now + 30_000).toISOString()
        };
      });
      if (!updated) return null;
      if (!isConfigGrantRecord(updated)) return null;
      const grant = consumedGrantFromRecord(updated);
      if (updated.preparedConfigBytes) {
        return {
          grant,
          preparedConfigBytes: Buffer.from(updated.preparedConfigBytes, "base64"),
          preparedHandoffDocumentIds: Array.isArray(updated.preparedHandoffDocumentIds)
            ? updated.preparedHandoffDocumentIds.filter((value: unknown): value is string => typeof value === "string")
            : []
        };
      }
      if (updated.preparationOwner === preparationToken) {
        return { grant, preparationToken };
      }
      await delay(100);
    }
    return null;
  }

  async completeGrantPreparation(
    token: string,
    courseId: string,
    contentId: string,
    preparationToken: string,
    configBytes: Buffer,
    handoffDocumentIds: string[]
  ): Promise<boolean> {
    const canonicalContentId = canonicalSebConfigContentId(contentId);
    if (!canonicalContentId || !/^[A-Za-z0-9_-]{43}$/u.test(token)) return false;
    const updated = await this.repositories.value.transientStates.update(grantDocumentId(token), (current) => {
      if (
        !isConfigGrantRecord(current) ||
        current.consumedAt ||
        !safeEqual(current.courseId, courseId) ||
        !safeEqual(current.contentId, canonicalContentId) ||
        current.configGrantReuseEligible !== true ||
        current.preparationState !== "preparing" ||
        current.preparationOwner !== preparationToken ||
        isExpired(current.expiresAt) ||
        (current.reuseExpiresAt && isExpired(current.reuseExpiresAt))
      ) {
        return null;
      }
      return {
        ...current,
        preparationState: "ready",
        preparedConfigBytes: configBytes.toString("base64"),
        preparedHandoffDocumentIds: handoffDocumentIds,
        preparationOwner: null,
        preparationLeaseExpiresAt: null
      };
    });
    return !!updated;
  }

  async failGrantPreparation(token: string, preparationToken: string): Promise<void> {
    if (!/^[A-Za-z0-9_-]{43}$/u.test(token)) return;
    await this.repositories.value.transientStates.update(grantDocumentId(token), (current) => {
      if (!current || current.preparationState !== "preparing" || current.preparationOwner !== preparationToken) {
        return current;
      }
      return {
        ...current,
        preparationState: "idle",
        downloadCount: Math.max(0, Number(current.downloadCount) - 1),
        preparationOwner: null,
        preparationLeaseExpiresAt: null
      };
    });
  }

  /**
   * Validates a configuration-download grant without consuming it.
   *
   * SEB for Windows probes a remote configuration with HEAD before issuing the
   * GET which actually downloads it. Treating that probe as a download forces
   * clients that fall back to a GET probe to burn the one-time grant before
   * they receive the configuration bytes.
   */
  async validateGrant(
    token: string | undefined | null,
    courseId: string,
    contentId: string,
    reuse?: SebConfigGrantReuseSettings
  ): Promise<boolean> {
    const canonicalContentId = canonicalSebConfigContentId(contentId);
    if (!canonicalContentId || !token || !/^[A-Za-z0-9_-]{43}$/u.test(token)) {
      return false;
    }
    const record = await this.repositories.value.transientStates.get(grantDocumentId(token));
    return (
      isConfigGrantRecord(record) &&
      !record.consumedAt &&
      !isExpired(record.expiresAt) &&
      (!reuse?.enabled ||
        record.configGrantReuseEligible !== true ||
        isReusableGrant(record, courseId, canonicalContentId, reuse)) &&
      safeEqual(record.courseId, courseId) &&
      safeEqual(record.contentId, canonicalContentId)
    );
  }

  async inspectGrant(
    token: string | undefined | null,
    courseId: string,
    contentId: string,
    reuse: SebConfigGrantReuseSettings
  ): Promise<ConsumedSebConfigGrant | null> {
    const canonical = canonicalSebConfigContentId(contentId);
    if (!canonical || !token || !/^[A-Za-z0-9_-]{43}$/u.test(token)) return null;
    const record = await this.repositories.value.transientStates.get(grantDocumentId(token));
    if (
      !isConfigGrantRecord(record) ||
      record.consumedAt ||
      isExpired(record.expiresAt) ||
      !safeEqual(record.courseId, courseId) ||
      !safeEqual(record.contentId, canonical) ||
      (reuse.enabled &&
        record.configGrantReuseEligible === true &&
        !isReusableGrant(record, courseId, canonical, reuse))
    )
      return null;
    return consumedGrantFromRecord(record);
  }

  getTokenTtlSeconds(): number {
    return GRANT_TTL_SECONDS;
  }
}

export function canonicalSebConfigContentId(contentId: string | undefined | null): string | null {
  const parsed = parseNewQuizContentId(contentId);
  if (parsed) {
    return contentId!;
  }
  const classicId = extractClassicQuizId(contentId);
  return classicId && /^[0-9]{1,20}$/u.test(classicId) ? classicQuizContentId(classicId) : null;
}

export function sebConfigSettingsFingerprint(
  courseId: string,
  contentId: string,
  setting: QuizSebSetting | ContentSebSetting,
  secret: string
): string {
  const canonicalContentId = canonicalSebConfigContentId(contentId);
  if (!canonicalContentId) {
    throw new Error("Invalid SEB configuration content ID");
  }
  if (!secret) {
    throw new Error("SEB configuration fingerprint secret is required");
  }
  return createHmac("sha256", secret)
    .update(`seb-config-settings-v1\0${courseId}\0${canonicalContentId}\0${sebConfigFingerprint(setting)}`, "utf8")
    .digest("base64url");
}

export function sameSebConfigSettingsFingerprint(left: string, right: string): boolean {
  return safeEqual(left, right);
}

function grantDocumentId(token: string): string {
  return createHash("sha256").update(`seb-config-grant:${token}`, "utf8").digest("hex");
}

function browserLaunchHandoffDocumentId(token: string): string {
  return createHash("sha256").update(`seb-browser-launch-handoff:${token}`, "utf8").digest("hex");
}

function isExpired(expiresAt: Date | string): boolean {
  const timestamp = new Date(expiresAt).getTime();
  return !Number.isFinite(timestamp) || timestamp <= Date.now();
}

export function isNativePolicyReference(value: unknown): value is NativeApplicationGrantReference {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const reference = value as Record<string, unknown>;
  return (
    typeof reference.rootAccountId === "string" &&
    /^\d+$/u.test(reference.rootAccountId) &&
    typeof reference.digest === "string" &&
    /^[A-Za-z0-9_-]{43}$/u.test(reference.digest)
  );
}

type ConfigGrantRecord = TransientStateRecord & {
  examSessionBinding?: SebExamGrantBinding;
  issuer: string;
  deploymentId: string;
  subject: string;
  canvasUserId: string;
  courseId: string;
  contentId: string;
  settingsFingerprint: string;
  requiresSessionHandoff: boolean;
  nativePolicyReference?: NativeApplicationGrantReference;
};

function isConfigGrantRecord(record: TransientStateRecord | null): record is ConfigGrantRecord {
  return (
    record?.kind === "seb-config-grant" &&
    record.version === 1 &&
    record.audience === "seb-config-download" &&
    record.action === "download" &&
    typeof record.issuer === "string" &&
    !!record.issuer &&
    typeof record.deploymentId === "string" &&
    !!record.deploymentId &&
    typeof record.subject === "string" &&
    !!record.subject &&
    typeof record.canvasUserId === "string" &&
    /^[0-9]+$/u.test(record.canvasUserId) &&
    typeof record.courseId === "string" &&
    !!record.courseId &&
    typeof record.contentId === "string" &&
    !!record.contentId &&
    typeof record.settingsFingerprint === "string" &&
    !!record.settingsFingerprint &&
    typeof record.requiresSessionHandoff === "boolean" &&
    (record.examSessionBinding === undefined || isExamGrantBinding(record.examSessionBinding)) &&
    (record.nativePolicyReference === undefined || isNativePolicyReference(record.nativePolicyReference))
  );
}

function consumedGrantFromRecord(record: ConfigGrantRecord): ConsumedSebConfigGrant {
  return {
    ...(record.examSessionBinding ? { examSessionBinding: record.examSessionBinding } : {}),
    issuer: record.issuer,
    subject: record.subject,
    deploymentId: record.deploymentId,
    canvasUserId: record.canvasUserId,
    courseId: record.courseId,
    contentId: record.contentId,
    settingsFingerprint: record.settingsFingerprint,
    ...(record.nativePolicyReference ? { nativePolicyReference: record.nativePolicyReference } : {}),
    requiresSessionHandoff: record.requiresSessionHandoff,
    launchAdmission: isCurrentLaunchAdmission(record.launchAdmission) ? record.launchAdmission : null,
    launchAdmissionRequired: record.launchAdmissionRequired === true,
    launchAttemptId:
      record.launchAdmission &&
      typeof record.launchAdmission === "object" &&
      typeof (record.launchAdmission as Record<string, unknown>).attemptId === "string"
        ? ((record.launchAdmission as Record<string, unknown>).attemptId as string)
        : null
  };
}

function isReusableGrant(
  record: ConfigGrantRecord,
  courseId: string,
  contentId: string,
  reuse: SebConfigGrantReuseSettings
): boolean {
  if (
    !record.configGrantReuseEligible ||
    record.consumedAt ||
    !safeEqual(record.courseId, courseId) ||
    !safeEqual(record.contentId, contentId)
  ) {
    return false;
  }
  const reuseExpiresAt = record.reuseExpiresAt ? new Date(record.reuseExpiresAt).getTime() : Infinity;
  const maxDownloads = Number.isSafeInteger(record.maxDownloads) ? record.maxDownloads : reuse.maxDownloads;
  return (
    !isExpired(record.expiresAt) && reuseExpiresAt > Date.now() && (Number(record.downloadCount) || 0) < maxDownloads
  );
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function isBrowserLaunchHandoffRecord(record: TransientStateRecord | null): record is TransientStateRecord & {
  sebLaunchUrl: string;
  browserReturnUrl: string;
  launchPurpose: SebBrowserLaunchPurpose;
  launchMode?: SebBrowserLaunchMode;
} {
  return (
    record?.kind === "seb-browser-launch-handoff" &&
    record.version === 1 &&
    record.audience === "seb-browser-launch" &&
    record.action === "open" &&
    isValidBrowserLaunchHandoff(record)
  );
}

function isValidBrowserLaunchHandoff(value: Record<string, unknown>): value is SebBrowserLaunchHandoff {
  return (
    isSafeSebLaunchUrl(value.sebLaunchUrl) &&
    isSafeBrowserReturnUrl(value.browserReturnUrl) &&
    (value.launchPurpose === "assessment" ||
      value.launchPurpose === "setup-check" ||
      value.launchPurpose === "student-list") &&
    (value.launchMode === undefined ||
      value.launchMode === "protocol" ||
      (value.launchMode === "download" && value.launchPurpose !== "setup-check"))
  );
}

function isSafeSebLaunchUrl(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 4_096) return false;
  try {
    const url = new URL(value);
    return (url.protocol === "seb:" || url.protocol === "sebs:") && !url.username && !url.password && !url.hash;
  } catch {
    return false;
  }
}

function isSafeBrowserReturnUrl(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 4_096) return false;
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") && !url.username && !url.password;
  } catch {
    return false;
  }
}
