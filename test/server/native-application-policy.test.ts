import { describe, expect, it } from "vitest";
import type { NativeApplicationProfile } from "../../src/shared/models/native-applications.js";
import { resolveNativeApplicationPolicy } from "../../src/server/services/native-application-policy.js";
import { ZOOM_APPLICATION_PROFILE } from "../../src/server/services/native-application-profiles.js";

function additionalProfile(): NativeApplicationProfile {
  return {
    id: "test-application",
    revision: 1,
    status: "approved",
    permittedProcesses: [
      {
        ...ZOOM_APPLICATION_PROFILE.permittedProcesses[0],
        executable: "Example.exe",
        originalName: "Example.exe"
      }
    ],
    prohibitedProcessOverrides: [],
    lockdown: {}
  };
}

describe("native application policy (trusted built-in profiles)", () => {
  it("preserves the complete legacy Zoom policy and process order", () => {
    expect(resolveNativeApplicationPolicy([ZOOM_APPLICATION_PROFILE])).toEqual({
      permittedProcesses: [
        {
          active: true,
          os: 1,
          title: "Zoom Workplace",
          description: "Supervision remota UTPL",
          executable: "Zoom.exe",
          originalName: "Zoom",
          path: "%APPDATA%\\Zoom\\bin",
          identifier: "",
          windowHandlingProcess: "",
          autostart: false,
          runInBackground: true,
          iconInTaskbar: true,
          allowUserToChooseApp: false,
          strongKill: false,
          arguments: []
        },
        {
          active: true,
          os: 1,
          title: "Zoom Capture Host",
          description: "Proceso auxiliar de Zoom",
          executable: "cpthost.exe",
          originalName: "CptHost.exe",
          path: "%APPDATA%\\Zoom\\bin",
          identifier: "",
          windowHandlingProcess: "",
          autostart: false,
          runInBackground: true,
          iconInTaskbar: false,
          allowUserToChooseApp: false,
          strongKill: false,
          arguments: []
        }
      ],
      prohibitedProcesses: [
        {
          active: false,
          currentUser: false,
          description: "",
          executable: "Zoom.exe",
          identifier: "",
          originalName: "Zoom.exe",
          os: 1,
          strongKill: false,
          user: ""
        }
      ],
      createNewDesktop: false,
      killExplorerShell: true,
      allowScreenSharing: true
    });
  });

  it("keeps the base policy unchanged without profiles", () => {
    expect(resolveNativeApplicationPolicy([])).toEqual({});
  });

  it("deduplicates identical profiles and processes", () => {
    const alias = { ...ZOOM_APPLICATION_PROFILE, id: "zoom-alias" };
    expect(resolveNativeApplicationPolicy([ZOOM_APPLICATION_PROFILE, alias, ZOOM_APPLICATION_PROFILE])).toEqual(
      resolveNativeApplicationPolicy([ZOOM_APPLICATION_PROFILE])
    );
  });

  it("resolves different profiles independently of input order", () => {
    const other = additionalProfile();
    const policy = resolveNativeApplicationPolicy([ZOOM_APPLICATION_PROFILE, other]);
    expect(policy).toEqual(resolveNativeApplicationPolicy([other, ZOOM_APPLICATION_PROFILE]));
    expect(policy.permittedProcesses).toHaveLength(3);
  });

  it("rejects conflicting revisions of the same profile", () => {
    expect(() =>
      resolveNativeApplicationPolicy([ZOOM_APPLICATION_PROFILE, { ...ZOOM_APPLICATION_PROFILE, revision: 2 }])
    ).toThrow("Conflicting native application definitions");
  });

  it("rejects conflicting executable definitions", () => {
    const other = additionalProfile();
    other.permittedProcesses = [{ ...ZOOM_APPLICATION_PROFILE.permittedProcesses[0], iconInTaskbar: false }];
    expect(() => resolveNativeApplicationPolicy([ZOOM_APPLICATION_PROFILE, other])).toThrow(
      "Conflicting native application definitions"
    );
  });

  it("rejects conflicting lockdown requirements", () => {
    const other = additionalProfile();
    other.lockdown = { createNewDesktop: true };
    expect(() => resolveNativeApplicationPolicy([ZOOM_APPLICATION_PROFILE, other])).toThrow(
      "Conflicting native application lockdown requirements"
    );
  });

  it("rejects unapproved profiles", () => {
    expect(() => resolveNativeApplicationPolicy([{ ...ZOOM_APPLICATION_PROFILE, status: "testing" }])).toThrow(
      "Invalid or unapproved native application profile"
    );
  });

  it("rejects a prohibition override for an unrelated executable", () => {
    const other = additionalProfile();
    other.prohibitedProcessOverrides = ZOOM_APPLICATION_PROFILE.prohibitedProcessOverrides;
    expect(() => resolveNativeApplicationPolicy([ZOOM_APPLICATION_PROFILE, other])).toThrow(
      "Invalid native application prohibition override"
    );
  });

  it("rejects an executable path in place of an executable name", () => {
    const other = additionalProfile();
    other.permittedProcesses = [{ ...other.permittedProcesses[0], executable: "../Example.exe" }];
    expect(() => resolveNativeApplicationPolicy([other])).toThrow("Invalid native application executable");
  });

  it("does not let changes to a resolved policy mutate the approved profile", () => {
    const policy = resolveNativeApplicationPolicy([ZOOM_APPLICATION_PROFILE]);
    policy.permittedProcesses![0].title = "Changed";
    expect(resolveNativeApplicationPolicy([ZOOM_APPLICATION_PROFILE]).permittedProcesses![0].title).toBe(
      "Zoom Workplace"
    );
  });
});
