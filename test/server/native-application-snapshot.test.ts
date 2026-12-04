// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import type { QuizSebSetting } from "../../src/shared/models.js";
import { AppConfig } from "../../src/server/config/app-config.js";
import { SebContentCoordinator } from "../../src/server/controllers/seb-content-coordinator.js";
import type { AssessmentService } from "../../src/server/services/assessment.service.js";
import { NativeApplicationSnapshot } from "../../src/server/services/native-application-snapshot.js";
import { resolveNativeApplicationPolicy } from "../../src/server/services/native-application-policy.js";
import { ZOOM_APPLICATION_PROFILE } from "../../src/server/services/native-application-profiles.js";
import { SebConfigKeyService } from "../../src/server/services/seb-config-key.service.js";
import { SebConfigurationService } from "../../src/server/services/seb-configuration.service.js";

const scope = { rootAccountId: "1", courseId: "101", contentId: "classicquiz_501" };
const zoom = () => ({
  revisions: [{ profileId: ZOOM_APPLICATION_PROFILE.id, revision: ZOOM_APPLICATION_PROFILE.revision }],
  policy: resolveNativeApplicationPolicy([ZOOM_APPLICATION_PROFILE])
});
const blocked = () => ({ revisions: [], policy: {} });

function fixture() {
  const config = new AppConfig();
  vi.spyOn(config, "getApplicationBaseUrl").mockReturnValue("https://tool.example.test");
  vi.spyOn(config, "getCanvasDomain").mockReturnValue("https://canvas.example.test");
  const setting = {
    quizId: "501",
    courseId: scope.courseId,
    sebRequired: true,
    enabled: true,
    accessCode: "CODE123",
    quitPassword: "unique-exit-passphrase",
    ssoDomains: [],
    educationalToolDomains: [],
    customDomains: [],
    externalTools: []
  } as QuizSebSetting;
  const assessments = {
    isCourseResetInProgress: vi.fn().mockResolvedValue(false),
    getQuiz: vi.fn().mockResolvedValue({
      id: "501",
      courseId: scope.courseId,
      htmlUrl: "https://canvas.example.test/courses/101/quizzes/501"
    }),
    getSebSettingForQuiz: vi.fn().mockResolvedValue(setting),
    getAssessmentRecord: vi.fn().mockResolvedValue({ courseId: scope.courseId, canvas: {}, seb: setting })
  } as unknown as AssessmentService;
  const generator = new SebConfigurationService(config);
  const configKey = new SebConfigKeyService();
  const coordinator = new SebContentCoordinator(config, assessments, generator, configKey);
  return { coordinator, generator, configKey, setting };
}

describe("Native application policy snapshots (internal, not enabled for live launches)", () => {
  it("binds the policy, revision and institutional scope to a deterministic digest", () => {
    const first = new NativeApplicationSnapshot(scope, zoom());
    expect(new NativeApplicationSnapshot(scope, zoom()).digest).toBe(first.digest);
    expect(new NativeApplicationSnapshot(scope, blocked()).digest).not.toBe(first.digest);
    expect(new NativeApplicationSnapshot({ ...scope, rootAccountId: "2" }, zoom()).digest).not.toBe(first.digest);
    const next = zoom();
    next.revisions[0]!.revision += 1;
    expect(new NativeApplicationSnapshot(scope, next).digest).not.toBe(first.digest);
  });

  it("isolates the policy from mutations and rejects a different assessment or course", () => {
    const source = zoom();
    const snapshot = new NativeApplicationSnapshot(scope, source);
    source.policy.allowScreenSharing = false;
    const policy = snapshot.policyFor(scope.courseId, scope.contentId);
    policy.allowScreenSharing = false;
    expect(snapshot.policyFor(scope.courseId, scope.contentId).allowScreenSharing).toBe(true);
    expect(() => snapshot.policyFor("102", scope.contentId)).toThrow("scope mismatch");
    expect(() => snapshot.policyFor(scope.courseId, "classicquiz_502")).toThrow("scope mismatch");
    expect(() => new NativeApplicationSnapshot({ ...scope, rootAccountId: "" }, zoom())).toThrow("Invalid");
  });

  it("keeps explicit snapshot fingerprints distinct and preserves the legacy path", async () => {
    const { coordinator } = fixture();
    const args = [scope.courseId, scope.contentId] as const;
    const original = await coordinator.resolveConfiguredTarget(...args);
    const enabled = await coordinator.resolveConfiguredTarget(...args, new NativeApplicationSnapshot(scope, zoom()));
    const disabled = await coordinator.resolveConfiguredTarget(
      ...args,
      new NativeApplicationSnapshot(scope, blocked())
    );
    expect(original).not.toBeNull();
    expect(enabled).not.toBeNull();
    expect(disabled).not.toBeNull();
    expect(enabled!.settingsFingerprint).not.toBe(disabled!.settingsFingerprint);
    expect(enabled!.settingsFingerprint).not.toBe(original!.settingsFingerprint);
    expect(await coordinator.resolveConfiguredTarget(...args)).toEqual(original);
  });

  it("separates cached downloads and computes the key with the same explicit policy", async () => {
    const { coordinator, generator, configKey, setting } = fixture();
    vi.spyOn(generator, "prepareSebConfigurationDownload").mockImplementation((plain) => plain);
    const generate = vi.spyOn(generator, "generateSebConfiguration");
    const args = [scope.courseId, scope.contentId] as const;
    const enabled = new NativeApplicationSnapshot(scope, zoom());
    const disabled = new NativeApplicationSnapshot(scope, blocked());
    const original = await coordinator.generateConfig(...args);
    const first = await coordinator.generateConfig(...args, undefined, undefined, enabled);
    const second = await coordinator.generateConfig(...args, undefined, undefined, disabled);
    expect(first).toEqual(original);
    expect(second).not.toEqual(first);
    expect(await coordinator.generateConfig(...args, undefined, undefined, enabled)).toEqual(first);
    expect(generate).toHaveBeenCalledTimes(3);
    expect(await coordinator.currentConfigKey(...args, setting, enabled)).toBe(configKey.computeConfigKey(first));
    expect(await coordinator.currentConfigKey(...args, setting, disabled)).toBe(configKey.computeConfigKey(second));
  });

  it("carries an explicit policy through grant configuration generation", async () => {
    const { coordinator, generator } = fixture();
    vi.spyOn(generator, "prepareSebConfigurationDownload").mockImplementation((plain) => plain);
    const snapshot = new NativeApplicationSnapshot(scope, blocked());
    const target = await coordinator.resolveConfiguredTarget(scope.courseId, scope.contentId, snapshot);
    expect(target).not.toBeNull();
    const generated = await coordinator.generateConfigForGrant(scope.courseId, scope.contentId, target!, "42", false);
    expect(generated.buffer).toEqual(
      await coordinator.generateConfig(scope.courseId, scope.contentId, undefined, undefined, snapshot)
    );
    expect(generated.buffer).not.toEqual(await coordinator.generateConfig(scope.courseId, scope.contentId));
  });

  it("revokes snapshot-bearing grants without a fresh policy or with a changed policy", async () => {
    const { coordinator } = fixture();
    const target = await coordinator.resolveConfiguredTarget(
      scope.courseId,
      scope.contentId,
      new NativeApplicationSnapshot(scope, zoom())
    );
    expect(target).not.toBeNull();
    const revoke = vi.fn().mockResolvedValue(undefined);
    await expect(coordinator.finalizeCourseScopedGrant(scope.courseId, target!, revoke, false)).rejects.toThrow(
      "snapshot refresh is required"
    );
    expect(revoke).toHaveBeenCalledTimes(1);
    expect(
      await coordinator.finalizeCourseScopedGrant(
        scope.courseId,
        target!,
        revoke,
        false,
        async () => new NativeApplicationSnapshot(scope, blocked())
      )
    ).toBeNull();
    expect(revoke).toHaveBeenCalledTimes(2);
    expect(
      await coordinator.finalizeCourseScopedGrant(
        scope.courseId,
        target!,
        revoke,
        false,
        async () => new NativeApplicationSnapshot(scope, zoom())
      )
    ).not.toBeNull();
    expect(revoke).toHaveBeenCalledTimes(2);
  });
});
