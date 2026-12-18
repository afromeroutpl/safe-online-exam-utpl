import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { createInMemoryRepositories, type RepositoryProvider } from "../../src/server/data/repositories.js";
import { DistributedAdmissionService } from "../../src/server/security/distributed-admission.js";
import type { VerifiedLtiPrincipal } from "../../src/server/security/verified-lti-principal.js";
import {
  SebConfigGrantRateLimitError,
  SebConfigGrantService,
  sebConfigSettingsFingerprint
} from "../../src/server/services/seb-config-grant.service.js";

const FINGERPRINT_SECRET = "test-seb-config-fingerprint-secret";

describe("SebConfigGrantService", () => {
  it("mints one-time grants bound to the verified principal and canonical target", async () => {
    const service = grantService();
    const fingerprint = sebConfigSettingsFingerprint("course-1", "101", classicSetting(), FINGERPRINT_SECRET);
    const token = await service.mintGrant(requestDouble(), principal(), "course-1", "101", fingerprint);

    await expect(service.consumeGrant(token, "course-1", "classicquiz_101")).resolves.toMatchObject({
      issuer: "https://canvas.example.edu",
      deploymentId: "deployment-1",
      subject: "opaque-student-1",
      canvasUserId: "12345",
      courseId: "course-1",
      contentId: "classicquiz_101",
      settingsFingerprint: fingerprint,
      requiresSessionHandoff: true,
      launchAdmissionRequired: false,
      launchAttemptId: null
    });
    await expect(service.consumeGrant(token, "course-1", "classicquiz_101")).resolves.toBeNull();
  });

  it("inspects a bound grant without consuming it", async () => {
    const service = grantService();
    const binding = { sessionId: "8f838d14-1c11-47ea-8f17-a20b3984a379", credentialHash: "a".repeat(64) };
    const token = await service.mintGrant(
      requestDouble(),
      principal(),
      "course-1",
      "101",
      "fingerprint",
      undefined,
      undefined,
      false,
      binding
    );
    const reuse = { enabled: false, ttlSeconds: 120, maxDownloads: 5 };
    for (let i = 0; i < 2; i++) {
      await expect(service.inspectGrant(token, "course-1", "101", reuse)).resolves.toMatchObject({
        examSessionBinding: binding
      });
    }
    await expect(service.inspectGrant(token, "course-1", "102", reuse)).resolves.toBeNull();
    await expect(service.consumeGrant(token, "course-1", "101")).resolves.toMatchObject({
      examSessionBinding: binding
    });
    await expect(service.inspectGrant(token, "course-1", "101", reuse)).resolves.toBeNull();
  });

  it("preserves the exclusive session binding when consuming a grant", async () => {
    const service = grantService();
    const binding = { sessionId: "8f838d14-1c11-47ea-8f17-a20b3984a379", credentialHash: "a".repeat(64) };
    const token = await service.mintGrant(
      requestDouble(),
      principal(),
      "course-1",
      "101",
      "fingerprint",
      undefined,
      undefined,
      false,
      binding
    );
    await expect(service.consumeGrant(token, "course-1", "classicquiz_101")).resolves.toMatchObject({
      examSessionBinding: binding
    });
    await expect(
      service.mintGrant(requestDouble(), principal(), "course-1", "101", "fingerprint", undefined, undefined, false, {
        ...binding,
        credentialHash: "invalid"
      })
    ).rejects.toThrow("Invalid exclusive SEB session binding");
  });

  it("carries a current learner admission and rejects it after expiry", async () => {
    const service = grantService();
    const fingerprint = sebConfigSettingsFingerprint("course-1", "101", classicSetting(), FINGERPRINT_SECRET);
    const admission = {
      attemptId: "8f838d14-1c11-47ea-8f17-a20b3984a379",
      digest: "a".repeat(43),
      method: "learner_canvas" as const,
      checkedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 60_000).toISOString()
    };
    const token = await service.mintGrant(requestDouble(), principal(), "course-1", "101", fingerprint, admission);
    await expect(service.consumeGrant(token, "course-1", "classicquiz_101")).resolves.toMatchObject({
      launchAdmission: admission,
      launchAdmissionRequired: true,
      launchAttemptId: admission.attemptId
    });

    const expired = await service.mintGrant(requestDouble(), principal(), "course-1", "101", fingerprint, {
      ...admission,
      expiresAt: new Date(Date.now() - 1_000).toISOString()
    });
    await expect(service.consumeGrant(expired, "course-1", "classicquiz_101")).resolves.toMatchObject({
      requiresSessionHandoff: true,
      launchAdmission: null,
      launchAdmissionRequired: true,
      launchAttemptId: admission.attemptId
    });
  });

  it("atomically burns a grant presented for a different course or content target", async () => {
    const service = grantService();
    const token = await service.mintGrant(
      requestDouble(),
      principal(),
      "course-1",
      "101",
      sebConfigSettingsFingerprint("course-1", "101", classicSetting(), FINGERPRINT_SECRET)
    );

    await expect(service.consumeGrant(token, "course-1", "classicquiz_102")).resolves.toBeNull();
    await expect(service.consumeGrant(token, "course-1", "classicquiz_101")).resolves.toBeNull();
  });

  it("stores browser launch details behind an opaque one-time handoff", async () => {
    const service = grantService();
    const handoff = {
      sebLaunchUrl: "sebs://tool.example.edu/seb/config/course-1/classicquiz_101.seb?grant=opaque",
      browserReturnUrl: "https://tool.example.edu/seb/launch/classicquiz_101",
      launchPurpose: "assessment" as const
    };

    const token = await service.mintBrowserLaunchHandoff(handoff);

    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/u);
    await expect(service.consumeBrowserLaunchHandoff(token)).resolves.toEqual(handoff);
    await expect(service.consumeBrowserLaunchHandoff(token)).resolves.toBeNull();
    await expect(service.getBrowserLaunchHandoffReturnUrl(token)).resolves.toBe(handoff.browserReturnUrl);
  });

  it.each(["protocol", "download"] as const)(
    "preserves the browser launch mode %s behind a one-time handoff",
    async (launchMode) => {
      const service = grantService();

      const handoff = {
        sebLaunchUrl: "sebs://tool.example.edu/seb/config/course-1/classicquiz_101.seb?grant=opaque",
        browserReturnUrl: "https://tool.example.edu/seb/launch/classicquiz_101",
        launchPurpose: "assessment" as const,
        launchMode
      };

      const token = await service.mintBrowserLaunchHandoff(handoff);

      expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/u);

      await expect(service.consumeBrowserLaunchHandoff(token)).resolves.toEqual(handoff);

      await expect(service.consumeBrowserLaunchHandoff(token)).resolves.toBeNull();

      await expect(service.getBrowserLaunchHandoffReturnUrl(token)).resolves.toBe(handoff.browserReturnUrl);
    }
  );

  it("rejects download mode for the setup check", async () => {
    const service = grantService();

    await expect(
      service.mintBrowserLaunchHandoff({
        sebLaunchUrl: "sebs://tool.example.edu/seb/check/config.seb",
        browserReturnUrl: "https://canvas.example.edu/courses/course-1",
        launchPurpose: "setup-check",
        launchMode: "download"
      })
    ).rejects.toThrow(/Invalid SEB browser launch handoff/u);
  });

  it("rejects an unknown browser launch mode", async () => {
    const service = grantService();

    await expect(
      service.mintBrowserLaunchHandoff({
        sebLaunchUrl: "sebs://tool.example.edu/seb/config/course-1/classicquiz_101.seb?grant=opaque",
        browserReturnUrl: "https://canvas.example.edu/courses/course-1",
        launchPurpose: "assessment",
        launchMode: "unsupported" as never
      })
    ).rejects.toThrow(/Invalid SEB browser launch handoff/u);
  });

  it("rejects unsafe browser launch handoff URLs", async () => {
    const service = grantService();

    await expect(
      service.mintBrowserLaunchHandoff({
        sebLaunchUrl: "https://tool.example.edu/seb/config/course-1/classicquiz_101.seb",
        browserReturnUrl: "https://tool.example.edu/seb/launch/classicquiz_101",
        launchPurpose: "assessment"
      })
    ).rejects.toThrow(/Invalid SEB browser launch handoff/u);
  });

  it("revokes an issued grant when the course state changes before release", async () => {
    const service = grantService();
    const token = await service.mintGrant(
      requestDouble(),
      principal(),
      "course-1",
      "101",
      sebConfigSettingsFingerprint("course-1", "101", classicSetting(), FINGERPRINT_SECRET)
    );

    await service.revokeGrant(token);

    await expect(service.consumeGrant(token, "course-1", "classicquiz_101")).resolves.toBeNull();
  });

  it("validates a Windows HEAD probe without consuming the one-time grant", async () => {
    const service = grantService();
    const token = await service.mintGrant(
      requestDouble(),
      principal(),
      "course-1",
      "101",
      sebConfigSettingsFingerprint("course-1", "101", classicSetting(), FINGERPRINT_SECRET)
    );

    await expect(service.validateGrant(token, "course-1", "classicquiz_101")).resolves.toBe(true);
    await expect(service.consumeGrant(token, "course-1", "classicquiz_101")).resolves.toMatchObject({
      contentId: "classicquiz_101"
    });
    await expect(service.validateGrant(token, "course-1", "classicquiz_101")).resolves.toBe(false);
  });

  it("reuses only an eligible password grant with one prepared binary and an atomic limit", async () => {
    const provider = { value: createInMemoryRepositories() } as RepositoryProvider;
    const service = new SebConfigGrantService(provider, new DistributedAdmissionService(provider));
    const token = await service.mintGrant(
      requestDouble(),
      principal(),
      "course-1",
      "101",
      "fingerprint",
      null,
      undefined,
      true
    );
    const reuse = { enabled: true, ttlSeconds: 120, maxDownloads: 5 };

    expect(await service.validateGrant(token, "course-1", "classicquiz_101", reuse)).toBe(true);
    const first = await service.acquireGrantForDownload(token, "course-1", "classicquiz_101", reuse);
    expect(first?.preparationToken).toMatch(/^[A-Za-z0-9_-]{22}$/u);
    expect((await provider.value.transientStates.get(hashGrant(token)))?.reuseStartedAt).toBeTypeOf("string");

    const bytes = Buffer.from("prepared-seb-config");
    await expect(
      service.completeGrantPreparation(token, "course-1", "classicquiz_101", first!.preparationToken!, bytes, [
        "handoff-1"
      ])
    ).resolves.toBe(true);

    const started = await provider.value.transientStates.get(hashGrant(token));
    const downloads = await Promise.all(
      Array.from({ length: 20 }, () => service.acquireGrantForDownload(token, "course-1", "classicquiz_101", reuse))
    );
    const successfulDownloads = downloads.filter((download) => download?.preparedConfigBytes);
    expect(successfulDownloads).toHaveLength(4);
    expect(successfulDownloads.every((download) => download?.preparedConfigBytes?.equals(bytes))).toBe(true);
    const finished = await provider.value.transientStates.get(hashGrant(token));
    expect(finished?.reuseStartedAt).toBe(started?.reuseStartedAt);
    expect(finished?.reuseExpiresAt).toBe(started?.reuseExpiresAt);
    await expect(service.acquireGrantForDownload(token, "course-1", "classicquiz_101", reuse)).resolves.toBeNull();
    expect(createHash("sha256").update(successfulDownloads[0]!.preparedConfigBytes!).digest("hex")).toBe(
      createHash("sha256").update(bytes).digest("hex")
    );

    await provider.value.transientStates.update(hashGrant(token), (current) => ({
      ...current,
      expiresAt: new Date(Date.now() - 1).toISOString()
    }));
    await expect(service.acquireGrantForDownload(token, "course-1", "classicquiz_101", reuse)).resolves.toBeNull();
  });

  it("recovers a reusable grant when preparation fails before bytes are stored", async () => {
    const provider = { value: createInMemoryRepositories() } as RepositoryProvider;
    const service = new SebConfigGrantService(provider, new DistributedAdmissionService(provider));
    const token = await service.mintGrant(
      requestDouble(),
      principal(),
      "course-1",
      "101",
      "fingerprint",
      null,
      undefined,
      true
    );
    const reuse = { enabled: true, ttlSeconds: 120, maxDownloads: 5 };
    const first = await service.acquireGrantForDownload(token, "course-1", "classicquiz_101", reuse);
    await expect(service.failGrantPreparation(token, first!.preparationToken!)).resolves.toBeUndefined();
    await expect(service.acquireGrantForDownload(token, "course-1", "classicquiz_101", reuse)).resolves.toMatchObject({
      preparationToken: expect.any(String)
    });
  });

  it("does not start reuse on HEAD and preserves one-time behavior for ineligible grants", async () => {
    const provider = { value: createInMemoryRepositories() } as RepositoryProvider;
    const service = new SebConfigGrantService(provider, new DistributedAdmissionService(provider));
    const token = await service.mintGrant(requestDouble(), principal(), "course-1", "101", "fingerprint");
    const reuse = { enabled: true, ttlSeconds: 120, maxDownloads: 5 };

    expect(await service.validateGrant(token, "course-1", "classicquiz_101", reuse)).toBe(true);
    const record = await provider.value.transientStates.get(hashGrant(token));
    expect(record?.reuseStartedAt).toBeUndefined();
    await expect(service.acquireGrantForDownload(token, "course-1", "classicquiz_101", reuse)).resolves.toMatchObject({
      grant: { contentId: "classicquiz_101" }
    });
    await expect(service.acquireGrantForDownload(token, "course-1", "classicquiz_101", reuse)).resolves.toBeNull();
  });

  it("rejects minting for a course outside the validated LTI principal", async () => {
    const service = grantService();

    await expect(service.mintGrant(requestDouble(), principal(), "course-2", "101", "fingerprint")).rejects.toThrow(
      /principal does not match/u
    );
  });

  it("keys settings fingerprints with a server secret", () => {
    const setting = classicSetting();
    const fingerprint = sebConfigSettingsFingerprint("course-1", "101", setting, FINGERPRINT_SECRET);

    expect(fingerprint).toMatch(/^[A-Za-z0-9_-]{43}$/u);
    expect(sebConfigSettingsFingerprint("course-1", "101", setting, FINGERPRINT_SECRET)).toBe(fingerprint);
    expect(sebConfigSettingsFingerprint("course-1", "101", setting, `${FINGERPRINT_SECRET}-rotated`)).not.toBe(
      fingerprint
    );
    expect(() => sebConfigSettingsFingerprint("course-1", "101", setting, "")).toThrow(/secret is required/u);
  });

  it.each([
    "quiz-1",
    "classicquiz_quiz-1",
    "classicquiz_12%2F34",
    "classicquiz_１２３",
    `classicquiz_${"1".repeat(21)}`,
    "classicquiz_12_extra"
  ])("rejects malformed public Classic Quiz identifier %s", async (contentId) => {
    await expect(
      grantService().mintGrant(requestDouble(), principal(), "course-1", contentId, "fingerprint")
    ).rejects.toThrow(/does not match/u);
  });

  it("uses a target-independent distributed principal budget", async () => {
    const service = grantService();
    for (let index = 0; index < 60; index += 1) {
      await expect(
        service.mintGrant(requestDouble(), principal(), "course-1", String(10_000 + index), `fingerprint-${index}`)
      ).resolves.toMatch(/^[A-Za-z0-9_-]{43}$/u);
    }

    await expect(
      service.mintGrant(requestDouble(), principal(), "course-1", "99999", "fingerprint-final")
    ).rejects.toBeInstanceOf(SebConfigGrantRateLimitError);
  });
});

function grantService(): SebConfigGrantService {
  const provider = { value: createInMemoryRepositories() } as RepositoryProvider;
  return new SebConfigGrantService(provider, new DistributedAdmissionService(provider));
}

function principal(): VerifiedLtiPrincipal {
  return {
    version: 1,
    issuer: "https://canvas.example.edu",
    deploymentId: "deployment-1",
    subject: "opaque-student-1",
    canvasUserId: "12345",
    courseId: "course-1",
    roles: ["http://purl.imsglobal.org/vocab/lis/v2/membership#Learner"],
    custom: {},
    authenticatedAt: "2026-01-01T00:00:00.000Z"
  };
}

function requestDouble(): any {
  return { ip: "192.0.2.10", socket: { remoteAddress: "192.0.2.10" } };
}

function hashGrant(token: string): string {
  return createHash("sha256").update(`seb-config-grant:${token}`, "utf8").digest("hex");
}

function classicSetting(): any {
  return {
    quizId: "101",
    courseId: "course-1",
    sebRequired: true,
    enabled: true,
    accessCode: "ACCESS",
    ssoDomains: [],
    educationalToolDomains: [],
    customDomains: [],
    urlRules: [],
    externalTools: []
  };
}
