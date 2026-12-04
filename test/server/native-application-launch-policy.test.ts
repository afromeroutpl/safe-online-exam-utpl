// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import type { VerifiedCourseLtiPrincipal } from "../../src/server/security/verified-lti-principal.js";
import { InMemoryNativeApplicationStore } from "../../src/server/data/in-memory-native-application-store.js";
import { NativeApplicationCatalog } from "../../src/server/services/native-application-catalog.js";
import {
  recoverNativeApplicationGrantSnapshot,
  resolveNativeApplicationLaunchSnapshot
} from "../../src/server/services/native-application-launch-policy.js";
import { createInMemoryRepositories, type RepositoryProvider } from "../../src/server/data/repositories.js";
import { DistributedAdmissionService } from "../../src/server/security/distributed-admission.js";
import { SebConfigGrantService } from "../../src/server/services/seb-config-grant.service.js";
import type { Request } from "express";

const principal: VerifiedCourseLtiPrincipal = {
  version: 1,
  issuer: "https://canvas.example.test",
  deploymentId: "deployment",
  subject: "student",
  canvasUserId: "42",
  courseId: "101",
  roles: ["http://purl.imsglobal.org/vocab/lis/v2/membership#Learner"],
  custom: { canvas_course_id: "101", canvas_root_account_id: "7" },
  authenticatedAt: "2026-12-04T00:00:00Z"
};
const courseId = "101";
const contentId = "classicquiz_501";
const connection = {
  id: "7:101",
  rootAccountId: "7",
  courseId,
  canvasOrigin: "https://canvas.example.test",
  connectedByUserId: "99"
};

async function setup() {
  const store = new InMemoryNativeApplicationStore();
  const catalog = new NativeApplicationCatalog(store);
  await catalog.initializeZoom("7", "99");
  const dependencies = {
    connections: { get: vi.fn().mockResolvedValue(connection) },
    canvas: {
      getCanvasDomain: vi.fn().mockReturnValue(connection.canvasOrigin),
      hasAccessToken: vi.fn().mockResolvedValue(true),
      getAdminCourse: vi.fn().mockResolvedValue({ id: courseId, rootAccountId: "7" })
    },
    assessments: { getAssessmentRecord: vi.fn().mockResolvedValue({ id: contentId, courseId }) },
    catalog: { resolve: vi.fn(catalog.resolve.bind(catalog)) }
  };
  return {
    store,
    dependencies,
    resolve: () => resolveNativeApplicationLaunchSnapshot(dependencies, principal, courseId, contentId)
  };
}

describe("Native application launch policy", () => {
  it("checks the connected course against live Canvas metadata before resolving the catalog", async () => {
    const fixture = await setup();
    const snapshot = await fixture.resolve();
    expect(fixture.dependencies.connections.get).toHaveBeenCalledWith("7:101");
    expect(fixture.dependencies.canvas.hasAccessToken).toHaveBeenCalledWith("99", "account_admin");
    expect(fixture.dependencies.canvas.getAdminCourse).toHaveBeenCalledWith("101", "99");
    expect(snapshot.grantReferenceFor(courseId, contentId)).toEqual({ rootAccountId: "7", digest: snapshot.digest });
    expect(snapshot.policyFor(courseId, contentId).permittedProcesses).toHaveLength(2);
  });

  it.each([null, { ...connection, rootAccountId: "8" }, { ...connection, canvasOrigin: "https://other.test" }])(
    "rejects missing or inconsistent institutional course connections",
    async (value) => {
      const fixture = await setup();
      fixture.dependencies.connections.get.mockResolvedValue(value);
      await expect(fixture.resolve()).rejects.toThrow("course connection is unavailable or inconsistent");
      expect(fixture.dependencies.canvas.getAdminCourse).not.toHaveBeenCalled();
      expect(fixture.dependencies.catalog.resolve).not.toHaveBeenCalled();
    }
  );

  it.each([null, "8"])("rejects missing or mismatched live Canvas root: %s", async (rootAccountId) => {
    const fixture = await setup();
    fixture.dependencies.canvas.getAdminCourse.mockResolvedValue({ id: courseId, rootAccountId });
    await expect(fixture.resolve()).rejects.toThrow("course/account mismatch");
    expect(fixture.dependencies.catalog.resolve).not.toHaveBeenCalled();
  });

  it("rejects unavailable admin credentials and mismatched assessment scope", async () => {
    const fixture = await setup();
    fixture.dependencies.canvas.hasAccessToken.mockResolvedValue(false);
    await expect(fixture.resolve()).rejects.toThrow("administrative Canvas connection is unavailable");
    expect(fixture.dependencies.canvas.getAdminCourse).not.toHaveBeenCalled();
    fixture.dependencies.canvas.hasAccessToken.mockResolvedValue(true);
    fixture.dependencies.assessments.getAssessmentRecord.mockResolvedValue({ id: contentId, courseId: "102" });
    await expect(fixture.resolve()).rejects.toThrow("assessment/course mismatch");
    expect(fixture.dependencies.catalog.resolve).not.toHaveBeenCalled();
  });

  it("recovers a reference and rejects it when the effective policy changes", async () => {
    const fixture = await setup();
    const snapshot = await fixture.resolve();
    const reference = snapshot.grantReferenceFor(courseId, contentId);
    const recover = () => recoverNativeApplicationGrantSnapshot(fixture.dependencies, courseId, contentId, reference);
    expect((await recover()).digest).toBe(snapshot.digest);
    await fixture.store.saveAssignment("7", {
      profileId: "zoom-workplace",
      revision: 1,
      scopeType: "account",
      courseId: "",
      contentId: "",
      policy: "blocked",
      updatedByUserId: "99"
    });
    await expect(recover()).rejects.toThrow("grant policy changed");
  });

  it("stores the reference in an opaque one-time grant and rejects a mismatched root", async () => {
    const fixture = await setup();
    const snapshot = await fixture.resolve();
    const provider = { value: createInMemoryRepositories() } as RepositoryProvider;
    const service = new SebConfigGrantService(provider, new DistributedAdmissionService(provider));
    const request = { ip: "192.0.2.10", socket: { remoteAddress: "192.0.2.10" } } as Request;
    const token = await service.mintGrant(request, principal, courseId, contentId, "fingerprint", null, snapshot);
    expect(await service.validateGrant(token, courseId, contentId)).toBe(true);
    const grant = await service.consumeGrant(token, courseId, contentId);
    expect(grant?.nativePolicyReference).toEqual(snapshot.grantReferenceFor(courseId, contentId));
    expect(await service.consumeGrant(token, courseId, contentId)).toBeNull();
    const wrongRoot = { ...principal, custom: { ...principal.custom, canvas_root_account_id: "8" } };
    await expect(
      service.mintGrant(request, wrongRoot, courseId, contentId, "fingerprint", null, snapshot)
    ).rejects.toThrow("grant root mismatch");
  });
});
