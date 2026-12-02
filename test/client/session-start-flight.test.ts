// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { createSessionStartCoordinator } from "../../src/client/lib/session-start-flight.js";

const path = "/seb/session/1/2/example";
const result = { success: true, sessionUrl: "https://canvas.example.edu/courses/1" };

describe("SEB session-start single flight", () => {
  it("shares one pending request between independent callers", async () => {
    const coordinator = createSessionStartCoordinator<typeof result>();
    const request = vi.fn(async () => result);
    const first = coordinator.start(path, request);
    const second = coordinator.start(path, request);
    expect(first).toBe(second);
    expect(await Promise.all([first.result, second.result])).toEqual([result, result]);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("does not send another request after the first one succeeds", async () => {
    const coordinator = createSessionStartCoordinator<typeof result>();
    const request = vi.fn(async () => result);
    await coordinator.start(path, request).result;
    await coordinator.start(path, request).result;
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("does not retry a rejected request with a possibly consumed token", async () => {
    const coordinator = createSessionStartCoordinator<typeof result>();
    const failure = new Error("Request failed");
    const request = vi.fn(async () => {
      throw failure;
    });
    await expect(coordinator.start(path, request).result).rejects.toBe(failure);
    await expect(coordinator.start(path, request).result).rejects.toBe(failure);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("allows only one navigation for a successful launch", async () => {
    const coordinator = createSessionStartCoordinator<typeof result>();
    const first = coordinator.start(path, async () => result);
    const second = coordinator.start(path, async () => result);
    await first.result;
    const redirect = vi.fn();
    first.redirectOnce(redirect);
    second.redirectOnce(redirect);
    expect(redirect).toHaveBeenCalledTimes(1);
  });

  it("uses separate requests for separate launch paths", async () => {
    const coordinator = createSessionStartCoordinator<typeof result>();
    const request = vi.fn(async (_headers: Record<string, string>) => result);
    await coordinator.start(path, request).result;
    await coordinator.start(path + "-fresh", request).result;
    expect(request).toHaveBeenCalledTimes(2);
    const [first, second] = request.mock.calls.map(([headers]) => headers);
    expect(first["X-SOE-Session-Page-Id"]).toMatch(/^[a-f0-9-]{36}$/u);
    expect(first["X-SOE-Session-Page-Id"]).toBe(second["X-SOE-Session-Page-Id"]);
    expect(first["X-SOE-Session-Request-Id"]).toMatch(/^[a-f0-9-]{36}$/u);
    expect(first["X-SOE-Session-Request-Id"]).not.toBe(second["X-SOE-Session-Request-Id"]);
  });

  it("does not share results across independently initialized coordinators", async () => {
    const first = createSessionStartCoordinator<typeof result>();
    const second = createSessionStartCoordinator<typeof result>();
    const request = vi.fn(async (_headers: Record<string, string>) => result);
    await first.start(path, request).result;
    await second.start(path, request).result;
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[0][0]["X-SOE-Session-Page-Id"]).not.toBe(
      request.mock.calls[1][0]["X-SOE-Session-Page-Id"]
    );
  });
});
