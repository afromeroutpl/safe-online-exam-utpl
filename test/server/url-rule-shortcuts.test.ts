import { describe, expect, it } from "vitest";
import {
  normalizeUrlRules,
  urlRulesToAllowedEntries,
  urlRuleShortcutPayloads,
  type SebUrlRule
} from "../../src/shared/models.js";
import { sebConfigFingerprint } from "../../src/server/services/seb-setting-fingerprint.js";
import { NativeApplicationSnapshot } from "../../src/server/services/native-application-snapshot.js";

const meeting: SebUrlRule = {
  id: "meeting",
  match: "exact",
  value: "https://example.zoom.us/j/12345678901",
  shortcut: { label: "Supervision", kind: "zoom-supervision" }
};
const web: SebUrlRule = {
  id: "web",
  match: "exact",
  value: "https://example.edu/resource",
  shortcut: { label: "Resource", kind: "web" }
};

describe("UTPL URL shortcuts", () => {
  it("preserves legacy URL rules without publishing shortcuts", () => {
    const rule: SebUrlRule = { id: "legacy", match: "exact", value: web.value };
    expect(normalizeUrlRules([rule])).toEqual([rule]);
    expect(urlRuleShortcutPayloads([rule], true)).toEqual([]);
  });
  it("publishes exact web resources without widening URL access", () => {
    expect(urlRulesToAllowedEntries([web, meeting])).toEqual([`exact:${web.value}`, `exact:${meeting.value}`]);
    expect(urlRuleShortcutPayloads([web, meeting], false)).toEqual([
      { id: "utpl:url-shortcut:1", label: "Resource", url: web.value }
    ]);
    expect(urlRuleShortcutPayloads([web, meeting], true)).toHaveLength(2);
  });
  it("rejects wildcard, broad, invalid and non-Zoom supervision URLs", () => {
    for (const value of [
      "https://zoom.us.example.edu/j/12345678901",
      "https://zoom.us/j/12345678901?redirect=https://example.edu",
      "zoommtg://zoom.us/j/12345678901",
      "https://zoom.us/j/*",
      "https://zoom.us/profile"
    ]) {
      expect(normalizeUrlRules([{ ...meeting, value }])).toEqual([]);
    }
    expect(normalizeUrlRules([{ ...web, match: "domain", value: "example.edu" }])).toEqual([]);
    expect(normalizeUrlRules([{ ...web, shortcut: { label: " ", kind: "web" } }])).toEqual([]);
  });
  it("binds shortcut changes to the setting fingerprint", () => {
    expect(sebConfigFingerprint({ urlRules: [web] })).not.toBe(
      sebConfigFingerprint({ urlRules: [{ ...web, shortcut: undefined }] })
    );
  });
  it("uses an independent scoped copy of the authorized revisions", () => {
    const scope = { rootAccountId: "1", courseId: "101", contentId: "classicquiz_501" };
    const resolved = { revisions: [{ profileId: "zoom-workplace", revision: 1 }], policy: {} };
    const snapshot = new NativeApplicationSnapshot(scope, resolved);
    resolved.revisions.length = 0;
    expect(snapshot.hasApplication("101", "classicquiz_501", "zoom-workplace")).toBe(true);
    expect(snapshot.hasApplication("101", "classicquiz_501", "teams")).toBe(false);
    expect(() => snapshot.hasApplication("102", "classicquiz_501", "zoom-workplace")).toThrow("scope mismatch");
  });
});
