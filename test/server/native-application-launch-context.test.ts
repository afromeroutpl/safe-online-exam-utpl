import { describe, expect, it } from "vitest";
import type { VerifiedCourseLtiPrincipal } from "../../src/server/security/verified-lti-principal.js";
import { nativeApplicationLaunchScope } from "../../src/server/services/native-application-launch-context.js";

const principal: VerifiedCourseLtiPrincipal = {
  version: 1,
  issuer: "https://canvas.example.test",
  deploymentId: "deployment",
  subject: "subject",
  canvasUserId: "42",
  courseId: "101",
  roles: [],
  custom: { canvas_course_id: "101", canvas_root_account_id: "7" },
  authenticatedAt: "2026-12-04T00:00:00Z"
};

describe("native application launch scope", () => {
  it("extracts the signed candidate scope and canonicalizes Classic Quiz ids", () => {
    expect(nativeApplicationLaunchScope(principal, "101", "501")).toEqual({
      rootAccountId: "7",
      courseId: "101",
      contentId: "classicquiz_501"
    });
  });

  it.each(["", "$Canvas.rootAccount.id", "invalid"])("rejects invalid root metadata: %s", (root) => {
    expect(() =>
      nativeApplicationLaunchScope(
        { ...principal, custom: { ...principal.custom, canvas_root_account_id: root } },
        "101",
        "501"
      )
    ).toThrow("scope is unavailable or inconsistent");
  });

  it("rejects mismatched course and root metadata", () => {
    expect(() => nativeApplicationLaunchScope(principal, "102", "501")).toThrow();
    expect(() => nativeApplicationLaunchScope({ ...principal, rootAccountId: "8" }, "101", "501")).toThrow();
  });
});
