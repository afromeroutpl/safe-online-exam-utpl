import { describe, expect, it, vi } from "vitest";
import { createInMemoryRepositories, type RepositoryProvider } from "../../src/server/data/repositories.js";
import { SebConfigKeyService } from "../../src/server/services/seb-config-key.service.js";
import { SebSessionHandoffService } from "../../src/server/services/seb-session-handoff.service.js";
import type { SebLaunchAdmission } from "../../src/server/services/seb-config-grant.service.js";

describe("SebSessionHandoffService", () => {
  it("preserves exclusive session context for direct and dynamic proof URLs and revokes it", async () => {
    const repositories = createInMemoryRepositories();
    const configKey = new SebConfigKeyService();
    const service = new SebSessionHandoffService({ value: repositories } as RepositoryProvider, configKey);
    const key = "a".repeat(64);
    const url = "https://canvas.example.edu/courses/1/assignments/2";
    const binding = {
      sessionId: "12345678-1234-1234-1234-123456789abc",
      credentialHash: "b".repeat(64),
      issuer: "https://canvas.example.edu",
      canvasUserId: "student-1"
    };
    const ids = await service.registerConfig("1", "newquiz:1:2", "settings", key, url, null, undefined, binding);
    for (const proofUrl of [url, `${url}/taking/3`]) {
      const hash = configKey.hashForUrl(proofUrl, key);
      await expect(
        service.resolveConfigProofContext("1", "newquiz:1:2", "settings", hash, proofUrl)
      ).resolves.toMatchObject({
        exclusiveSession: binding
      });
    }
    await service.revokeConfigs(ids);
    await expect(
      service.resolveConfigProofContext("1", "newquiz:1:2", "settings", configKey.hashForUrl(url, key), url)
    ).resolves.toBeNull();
  });

  it("rejects malformed exclusive session context without persisting a configuration", async () => {
    const repositories = createInMemoryRepositories();
    const service = new SebSessionHandoffService(
      { value: repositories } as RepositoryProvider,
      new SebConfigKeyService()
    );
    await expect(
      service.registerConfig(
        "1",
        "classicquiz_2",
        "settings",
        "a".repeat(64),
        "https://canvas.example.edu/courses/1/quizzes/2/take",
        null,
        undefined,
        {
          sessionId: "invalid",
          credentialHash: "b".repeat(64),
          issuer: "https://canvas.example.edu",
          canvasUserId: "student-1"
        }
      )
    ).rejects.toThrow("Invalid SEB session handoff configuration");
    await expect(repositories.transientStates.find([{ field: "courseId", op: "==", value: "1" }])).resolves.toEqual([]);
  });

  it("accepts a registered Config Key only for its course, content, settings, and Canvas quiz URL", async () => {
    const repositories = createInMemoryRepositories();
    const configKey = new SebConfigKeyService();
    const service = new SebSessionHandoffService({ value: repositories } as RepositoryProvider, configKey);
    const configKeyValue = "a".repeat(64);
    const returnTo = "https://canvas.example.edu/courses/1/quizzes/2/take";

    await service.registerConfig("course-1", "classicquiz_2", "settings-1", configKeyValue, returnTo);

    const hash = configKey.hashForUrl(returnTo, configKeyValue);
    await expect(service.resolveConfigKey("course-1", "classicquiz_2", "settings-1", hash, returnTo)).resolves.toBe(
      configKeyValue
    );
    await expect(
      service.resolveConfigKey("course-1", "classicquiz_2", "settings-2", hash, returnTo)
    ).resolves.toBeNull();
    await expect(
      service.resolveConfigKey("course-2", "classicquiz_2", "settings-1", hash, returnTo)
    ).resolves.toBeNull();
  });

  it("permits the expected Canvas URL with query parameters through its registered queryless proof hash", async () => {
    const repositories = createInMemoryRepositories();
    const configKey = new SebConfigKeyService();
    const service = new SebSessionHandoffService({ value: repositories } as RepositoryProvider, configKey);
    const configKeyValue = "b".repeat(64);
    const returnTo = "https://canvas.example.edu/courses/1/quizzes/2/take";
    const actualUrl = `${returnTo}?attempt=1`;

    await service.registerConfig("course-1", "classicquiz_2", "settings-1", configKeyValue, returnTo);

    const querylessHash = configKey.hashForUrl(returnTo, configKeyValue);
    await expect(
      service.resolveConfigKey("course-1", "classicquiz_2", "settings-1", querylessHash, actualUrl)
    ).resolves.toBe(configKeyValue);
  });

  it("revokes only the requested handoff configs when course state changes during generation", async () => {
    const repositories = createInMemoryRepositories();
    const configKey = new SebConfigKeyService();
    const service = new SebSessionHandoffService({ value: repositories } as RepositoryProvider, configKey);
    const firstConfigKey = "d".repeat(64);
    const secondConfigKey = "e".repeat(64);
    const returnTo = "https://canvas.example.edu/courses/1/quizzes/2/take";
    const firstHash = configKey.hashForUrl(returnTo, firstConfigKey);
    const secondHash = configKey.hashForUrl(returnTo, secondConfigKey);
    const firstDocumentIds = await service.registerConfig(
      "course-1",
      "classicquiz_2",
      "settings-1",
      firstConfigKey,
      returnTo
    );
    await service.registerConfig("course-1", "classicquiz_2", "settings-1", secondConfigKey, returnTo);

    await service.revokeConfigs(firstDocumentIds);

    await expect(
      service.resolveConfigKey("course-1", "classicquiz_2", "settings-1", firstHash, returnTo)
    ).resolves.toBeNull();
    await expect(
      service.resolveConfigKey("course-1", "classicquiz_2", "settings-1", secondHash, returnTo)
    ).resolves.toBe(secondConfigKey);
  });

  it("removes partial registrations when one handoff document cannot be claimed", async () => {
    const repositories = createInMemoryRepositories();
    const configKey = new SebConfigKeyService();
    const service = new SebSessionHandoffService({ value: repositories } as RepositoryProvider, configKey);
    const originalClaim = repositories.transientStates.claim.bind(repositories.transientStates);
    let claimCount = 0;
    vi.spyOn(repositories.transientStates, "claim").mockImplementation(async (id, value) => {
      claimCount += 1;
      return claimCount === 2 ? false : originalClaim(id, value);
    });

    await expect(
      service.registerConfig(
        "course-1",
        "classicquiz_2",
        "settings-1",
        "f".repeat(64),
        "https://canvas.example.edu/courses/1/quizzes/2/take?attempt=1"
      )
    ).rejects.toThrow("Unable to register SEB session handoff configuration");

    await expect(
      repositories.transientStates.find([{ field: "courseId", op: "==", value: "course-1" }])
    ).resolves.toEqual([]);
  });

  it("accepts a New Quiz attempt URL reached after Canvas leaves the registered assignment route", async () => {
    const repositories = createInMemoryRepositories();
    const configKey = new SebConfigKeyService();
    const service = new SebSessionHandoffService({ value: repositories } as RepositoryProvider, configKey);
    const configKeyValue = "c".repeat(64);
    const contentId = "newquiz:11825:437577";
    const returnTo = "https://canvas.example.edu/courses/11825/assignments/437577";
    const attemptUrl = `${returnTo}/taking/31358`;

    await service.registerConfig("11825", contentId, "settings-1", configKeyValue, returnTo);

    await expect(
      service.resolveConfigKey(
        "11825",
        contentId,
        "settings-1",
        configKey.hashForUrl(attemptUrl, configKeyValue),
        attemptUrl
      )
    ).resolves.toBe(configKeyValue);

    const otherAssignmentUrl = "https://canvas.example.edu/courses/11825/assignments/437578/taking/31358";
    await expect(
      service.resolveConfigKey(
        "11825",
        contentId,
        "settings-1",
        configKey.hashForUrl(otherAssignmentUrl, configKeyValue),
        otherAssignmentUrl
      )
    ).resolves.toBeNull();
  });

  it("preserves whether learner admission was required after that admission expires", async () => {
    const repositories = createInMemoryRepositories();
    const configKey = new SebConfigKeyService();
    const service = new SebSessionHandoffService({ value: repositories } as RepositoryProvider, configKey);
    const configKeyValue = "7".repeat(64);
    const returnTo = "https://canvas.example.edu/courses/1/quizzes/2/take";
    const admission: SebLaunchAdmission = {
      attemptId: "8f838d14-1c11-47ea-8f17-a20b3984a379",
      digest: "a".repeat(43),
      method: "learner_canvas",
      checkedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() - 1_000).toISOString()
    };

    await service.registerConfig("course-1", "classicquiz_2", "settings-1", configKeyValue, returnTo, admission);

    const context = await service.resolveConfigProofContext(
      "course-1",
      "classicquiz_2",
      "settings-1",
      configKey.hashForUrl(returnTo, configKeyValue),
      returnTo
    );
    expect(context).toMatchObject({
      configKey: configKeyValue,
      launchAdmission: null,
      launchAdmissionRequired: true
    });
  });
});

describe("Institutional policy references in pending session starts", () => {
  const token = "A".repeat(43);
  const startUrl = `https://tool.example.edu/seb/session/101/classicquiz_501/${token}`;
  const reference = { rootAccountId: "1", digest: "B".repeat(43) };
  const input = {
    canvasUserId: "42",
    courseId: "101",
    contentId: "classicquiz_501",
    settingsFingerprint: "settings-1",
    configKey: "a".repeat(64),
    returnTo: "https://canvas.example.edu/courses/101/quizzes/501/take"
  };

  function fixture() {
    const repositories = createInMemoryRepositories();
    const configKey = new SebConfigKeyService();
    const service = new SebSessionHandoffService({ value: repositories } as RepositoryProvider, configKey);
    return { repositories, configKey, service };
  }

  it("preserves a policy reference during atomic consumption without allowing a second use", async () => {
    const { service, configKey } = fixture();
    const supplied = { ...reference };
    await service.registerSessionStart(token, { ...input, nativePolicyReference: supplied });
    supplied.rootAccountId = "2";
    const hash = configKey.hashForUrl(startUrl, input.configKey);
    expect(await service.getSessionStart(token, input.courseId, input.contentId)).toMatchObject({
      nativePolicyReference: reference
    });
    expect(await service.consumeSessionStart(token, "102", input.contentId, hash, startUrl)).toBeNull();
    const results = await Promise.all([
      service.consumeSessionStart(token, input.courseId, input.contentId, hash, startUrl),
      service.consumeSessionStart(token, input.courseId, input.contentId, hash, startUrl)
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(results.find(Boolean)).toMatchObject({ nativePolicyReference: reference });
  });

  it("rejects malformed policy references before registration", async () => {
    const { service } = fixture();
    await expect(
      service.registerSessionStart(token, { ...input, nativePolicyReference: { ...reference, digest: "invalid" } })
    ).rejects.toThrow("Invalid Canvas session handoff");
    expect(await service.getSessionStart(token, input.courseId, input.contentId)).toBeNull();
  });

  it("rejects a malformed reference in persisted server state", async () => {
    const { repositories, service } = fixture();
    const id = await service.registerSessionStart(token, { ...input, nativePolicyReference: reference });
    const record = await repositories.transientStates.get(id);
    expect(record).not.toBeNull();
    await repositories.transientStates.delete(id);
    await repositories.transientStates.claim(id, { ...record!, nativePolicyReference: null });
    expect(await service.getSessionStart(token, input.courseId, input.contentId)).toBeNull();
  });
});

describe("Institutional references in registered configuration proofs", () => {
  const reference = { rootAccountId: "7", digest: "B".repeat(43) };
  const key = "a".repeat(64);

  it.each([
    ["classicquiz_501", "https://canvas.example.edu/courses/101/quizzes/501/take", ""],
    ["newquiz:101:501", "https://canvas.example.edu/courses/101/assignments/501", "/taking/123"]
  ])("requires the matching institutional reference for %s", async (contentId, returnTo, suffix) => {
    const repositories = createInMemoryRepositories();
    const configKey = new SebConfigKeyService();
    const service = new SebSessionHandoffService({ value: repositories } as RepositoryProvider, configKey);
    const supplied = { ...reference };
    await service.registerConfig("101", contentId, "settings-1", key, returnTo, null, supplied);
    supplied.rootAccountId = "8";
    const url = returnTo + suffix;
    const hash = configKey.hashForUrl(url, key);
    const resolve = (expected?: typeof reference) =>
      service.resolveConfigProofContext("101", contentId, "settings-1", hash, url, expected);
    expect(await resolve()).toBeNull();
    expect(await resolve({ ...reference, rootAccountId: "8" })).toBeNull();
    expect(await resolve({ ...reference, digest: "C".repeat(43) })).toBeNull();
    expect(await resolve(reference)).toMatchObject({ configKey: key, nativePolicyReference: reference });
  });

  it("does not accept a legacy proof as a dynamic proof and rejects malformed references", async () => {
    const repositories = createInMemoryRepositories();
    const configKey = new SebConfigKeyService();
    const service = new SebSessionHandoffService({ value: repositories } as RepositoryProvider, configKey);
    const url = "https://canvas.example.edu/courses/101/quizzes/501/take";
    await expect(
      service.registerConfig("101", "classicquiz_501", "settings-1", key, url, null, {
        ...reference,
        digest: "invalid"
      })
    ).rejects.toThrow("Invalid SEB session handoff configuration");
    await service.registerConfig("101", "classicquiz_501", "settings-1", key, url);
    const hash = configKey.hashForUrl(url, key);
    expect(await service.resolveConfigKey("101", "classicquiz_501", "settings-1", hash, url, reference)).toBeNull();
    expect(await service.resolveConfigKey("101", "classicquiz_501", "settings-1", hash, url)).toBe(key);
  });
});
