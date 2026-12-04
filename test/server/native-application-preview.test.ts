// @vitest-environment node
import type { Request } from "express";
import { describe, expect, it, vi } from "vitest";
import type { AssessmentRecord } from "../../src/shared/models.js";
import type { ResolvedNativeApplicationPolicy } from "../../src/shared/models/native-applications.js";
import { AppConfig } from "../../src/server/config/app-config.js";
import { InMemoryNativeApplicationStore } from "../../src/server/data/in-memory-native-application-store.js";
import type { AdminAuthorizationService } from "../../src/server/services/admin-authorization.service.js";
import { NativeApplicationCatalog } from "../../src/server/services/native-application-catalog.js";
import { previewInstitutionalNativePolicy } from "../../src/server/services/native-application-preview.js";
import { SebConfigKeyService } from "../../src/server/services/seb-config-key.service.js";
import { SebConfigurationService } from "../../src/server/services/seb-configuration.service.js";
import * as plist from "plist";

const input = {
  courseId: "101",
  contentId: "classicquiz_501",
  startUrl: "https://canvas.example.test/courses/101/quizzes/501/take",
  accessCode: "CODE123",
  quitPassword: "unique-exit-passphrase"
};

function setup() {
  const store = new InMemoryNativeApplicationStore();
  const catalog = new NativeApplicationCatalog(store);
  const authorized = {
    principal: { rootAccountId: "1", canvasUserId: "42" },
    course: { id: "101", rootAccountId: "1" }
  } as Awaited<ReturnType<AdminAuthorizationService["requireAdminForCourse"]>>;
  const authorization = { requireAdminForCourse: vi.fn().mockResolvedValue(authorized) };
  const assessments = {
    getAssessmentRecord: vi
      .fn()
      .mockResolvedValue({ id: input.contentId, courseId: input.courseId } as AssessmentRecord)
  };
  const configKey = new SebConfigKeyService();
  const request = {} as Request;
  const config = new AppConfig();
  vi.spyOn(config, "getApplicationBaseUrl").mockReturnValue("https://tool.example.test");
  vi.spyOn(config, "getCanvasDomain").mockReturnValue("https://canvas.example.test");
  const generator = new SebConfigurationService(config);
  const coordinator = {
    generatePlainConfigUncached: vi.fn(
      async (
        _course: string,
        _content: string,
        _url?: string,
        _start?: string,
        policy?: ResolvedNativeApplicationPolicy
      ) => generator.generateSebConfiguration(input, policy)
    )
  };
  const dependencies = { authorization, assessments, catalog, coordinator, configKey };
  const preview = () => previewInstitutionalNativePolicy(dependencies, request, input.courseId, "501");
  return {
    store,
    catalog,
    authorized,
    authorization,
    assessments,
    coordinator,
    configKey,
    generator,
    request,
    preview
  };
}

describe("Institutional native application preview", () => {
  it("initializes the verified account and preserves the original plist and Config Key", async () => {
    const fixture = setup();
    const original = fixture.generator.generateSebConfiguration(input);
    const result = await fixture.preview();
    expect(fixture.authorization.requireAdminForCourse).toHaveBeenCalledWith(fixture.request, "101", true);
    expect(result).toEqual({
      revisions: [{ profileId: "zoom-workplace", revision: 1 }],
      configKey: fixture.configKey.computeConfigKey(original)
    });
    expect(await fixture.coordinator.generatePlainConfigUncached.mock.results[0]!.value).toEqual(original);
  });

  it("does not restore Zoom when the institutional assignment is blocked", async () => {
    const fixture = setup();
    await fixture.preview();
    await fixture.store.saveAssignment("1", {
      profileId: "zoom-workplace",
      revision: 1,
      scopeType: "account",
      courseId: "",
      contentId: "",
      policy: "blocked",
      updatedByUserId: "42"
    });
    const result = await fixture.preview();
    const plain = await fixture.coordinator.generatePlainConfigUncached.mock.results[1]!.value;
    const parsed = plist.parse(plain.toString("utf8")) as Record<string, unknown>;
    expect(result.revisions).toEqual([]);
    expect(parsed.permittedProcesses).toBeUndefined();
    expect(parsed.createNewDesktop).toBe(true);
    expect(parsed.allowScreenSharing).toBe(false);
    expect(result.configKey).not.toBe(
      fixture.configKey.computeConfigKey(fixture.generator.generateSebConfiguration(input))
    );
  });

  it("rejects a mismatched root account before creating catalog records", async () => {
    const fixture = setup();
    fixture.authorization.requireAdminForCourse.mockResolvedValue({
      ...fixture.authorized,
      course: { ...fixture.authorized.course, rootAccountId: "2" }
    });
    await expect(fixture.preview()).rejects.toThrow("course/account mismatch");
    expect(await fixture.store.listProfiles("1")).toEqual([]);
    expect(fixture.coordinator.generatePlainConfigUncached).not.toHaveBeenCalled();
  });

  it("rejects an assessment from another course before initializing the catalog", async () => {
    const fixture = setup();
    fixture.assessments.getAssessmentRecord.mockResolvedValue({ id: input.contentId, courseId: "102" });
    await expect(fixture.preview()).rejects.toThrow("assessment/course mismatch");
    expect(await fixture.store.listProfiles("1")).toEqual([]);
  });

  it("propagates authorization failures without writing catalog records", async () => {
    const fixture = setup();
    fixture.authorization.requireAdminForCourse.mockRejectedValue(new Error("access denied"));
    await expect(fixture.preview()).rejects.toThrow("access denied");
    expect(await fixture.store.listProfiles("1")).toEqual([]);
  });
});
