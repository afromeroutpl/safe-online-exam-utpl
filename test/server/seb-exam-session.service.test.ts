import { describe, expect, it } from "vitest";
import { type AppConfig, loadConfigFromEnv } from "../../src/server/config/app-config.js";
import type { Request } from "express";
import type { PostgresDatabase } from "../../src/server/data/postgres-client.js";
import { SebExamSessionService } from "../../src/server/services/seb-exam-session.service.js";

describe("SEB exclusive exam session service", () => {
  const service = new SebExamSessionService({} as PostgresDatabase, { value: loadConfigFromEnv({}) } as AppConfig);

  it("generates cryptographically random credentials", () => {
    const first = service.createCredential();
    const second = service.createCredential();

    expect(first.token).toMatch(/^[A-Za-z0-9_-]{43}$/u);
    expect(first.tokenHash).toMatch(/^[a-f0-9]{64}$/u);
    expect(first.token).not.toBe(second.token);
    expect(first.tokenHash).not.toBe(second.tokenHash);
  });

  it("produces a stable SHA-256 credential hash", () => {
    const credential = service.createCredential();

    expect(service.hashCredential(credential.token)).toBe(credential.tokenHash);
  });

  it("rejects invalid credentials", () => {
    expect(() => service.hashCredential("")).toThrow();
    expect(() => service.hashCredential("invalid-token")).toThrow();
  });

  it("accepts a valid IPv4 address", () => {
    const request = {
      ip: "192.0.2.10"
    } as Request;

    expect(service.resolveClientIp(request)).toBe("192.0.2.10");
  });

  it("accepts a valid IPv6 address", () => {
    const request = {
      ip: "2001:db8::1"
    } as Request;

    expect(service.resolveClientIp(request)).toBe("2001:db8::1");
  });

  it("normalizes IPv4-mapped IPv6 addresses", () => {
    const request = {
      ip: "::ffff:192.0.2.10"
    } as Request;

    expect(service.resolveClientIp(request)).toBe("192.0.2.10");
  });

  it("rejects missing or invalid IP addresses", () => {
    expect(() => service.resolveClientIp({} as Request)).toThrow();

    expect(() => service.resolveClientIp({ ip: "invalid" } as Request)).toThrow();
  });

  it("does not read untrusted forwarded headers directly", () => {
    const request = {
      ip: "192.0.2.10",
      headers: {
        "x-forwarded-for": "203.0.113.20"
      }
    } as unknown as Request;

    expect(service.resolveClientIp(request)).toBe("192.0.2.10");
  });
});
