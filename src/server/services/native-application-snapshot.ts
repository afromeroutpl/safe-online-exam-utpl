import { createHash } from "node:crypto";
import type { ResolvedNativeApplicationPolicy } from "../../shared/models/native-applications.js";
import type { NativeApplicationScope, ResolvedNativeApplicationCatalog } from "./native-application-catalog.js";

export interface NativeApplicationGrantReference {
  rootAccountId: string;
  digest: string;
}

// Only construct from a trusted catalog result and an independently authorized scope.
// This is an internal value, not a request DTO or a persisted grant.
export class NativeApplicationSnapshot {
  readonly digest: string;
  private readonly scope: NativeApplicationScope;
  private readonly revisions: ResolvedNativeApplicationCatalog["revisions"];
  private readonly policy: ResolvedNativeApplicationPolicy;

  constructor(scope: NativeApplicationScope, resolved: ResolvedNativeApplicationCatalog) {
    if ([scope.rootAccountId, scope.courseId, scope.contentId].some((id) => !id.trim())) {
      throw new Error("Invalid native application snapshot scope");
    }
    this.scope = structuredClone(scope);
    this.policy = structuredClone(resolved.policy);
    this.revisions = structuredClone(resolved.revisions);
    this.digest = createHash("sha256")
      .update("native-application-snapshot-v1\0", "utf8")
      .update(
        canonicalJson({
          scope: this.scope,
          revisions: [...resolved.revisions].sort((a, b) =>
            a.profileId < b.profileId ? -1 : a.profileId > b.profileId ? 1 : a.revision - b.revision
          ),
          policy: this.policy
        }),
        "utf8"
      )
      .digest("base64url");
  }

  grantReferenceFor(courseId: string, contentId: string): NativeApplicationGrantReference {
    if (this.scope.courseId !== courseId || this.scope.contentId !== contentId) {
      throw new Error("Native application snapshot scope mismatch");
    }
    return { rootAccountId: this.scope.rootAccountId, digest: this.digest };
  }

  hasApplication(courseId: string, contentId: string, profileId: string): boolean {
    this.grantReferenceFor(courseId, contentId);
    return this.revisions.some((revision) => revision.profileId === profileId);
  }

  policyFor(courseId: string, contentId: string): ResolvedNativeApplicationPolicy {
    if (this.scope.courseId !== courseId || this.scope.contentId !== contentId) {
      throw new Error("Native application snapshot scope mismatch");
    }
    return structuredClone(this.policy);
  }
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "undefined";
}
