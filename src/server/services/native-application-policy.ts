import type {
  NativeApplicationLockdown,
  NativeApplicationProfile,
  ResolvedNativeApplicationPolicy,
  SebPermittedProcess,
  SebProhibitedProcessOverride
} from "../../shared/models/native-applications.js";

const LOCKDOWN_KEYS = ["createNewDesktop", "killExplorerShell", "allowScreenSharing"] as const;

function processKey(process: { os: number; executable: string }): string {
  if (process.os !== 1 || !/^[a-z0-9][a-z0-9 ._-]*\.exe$/iu.test(process.executable)) {
    throw new Error("Invalid native application executable");
  }
  return `${process.os}:${process.executable.toLowerCase()}`;
}

// The built-in profiles have canonical property order. Compare complete records
// conservatively; differing definitions of the same executable are conflicts.
function insertUnique<T>(records: Map<string, T>, key: string, record: T): void {
  const existing = records.get(key);
  if (existing !== undefined && JSON.stringify(existing) !== JSON.stringify(record)) {
    throw new Error("Conflicting native application definitions");
  }
  if (existing === undefined) records.set(key, structuredClone(record));
}

// Pure resolver for trusted code-defined profiles. No persisted or user-supplied
// policy is enabled until the authorization and fingerprint work in alpha.2.
export function resolveNativeApplicationPolicy(
  profiles: readonly NativeApplicationProfile[]
): ResolvedNativeApplicationPolicy {
  const unique = new Map<string, NativeApplicationProfile>();
  const permitted = new Map<string, SebPermittedProcess>();
  const prohibited = new Map<string, SebProhibitedProcessOverride>();
  const lockdown: NativeApplicationLockdown = {};

  for (const profile of profiles) {
    if (
      !/^[a-z0-9][a-z0-9-]*$/u.test(profile.id) ||
      !Number.isSafeInteger(profile.revision) ||
      profile.revision < 1 ||
      profile.status !== "approved" ||
      profile.permittedProcesses.length === 0
    ) {
      throw new Error("Invalid or unapproved native application profile");
    }
    insertUnique(unique, profile.id, profile);
  }

  for (const id of [...unique.keys()].sort()) {
    const profile = unique.get(id)!;
    const profileProcesses = new Set<string>();
    for (const process of profile.permittedProcesses) {
      const key = processKey(process);
      if (process.active !== true || process.allowUserToChooseApp !== false || process.arguments.length !== 0) {
        throw new Error("Invalid native application process policy");
      }
      profileProcesses.add(key);
      insertUnique(permitted, key, process);
    }
    for (const override of profile.prohibitedProcessOverrides) {
      const key = processKey(override);
      if (override.active !== false || !profileProcesses.has(key)) {
        throw new Error("Invalid native application prohibition override");
      }
      insertUnique(prohibited, key, override);
    }
    for (const key of LOCKDOWN_KEYS) {
      const value = profile.lockdown[key];
      if (value === undefined) continue;
      if (typeof value !== "boolean" || (lockdown[key] !== undefined && lockdown[key] !== value)) {
        throw new Error("Conflicting native application lockdown requirements");
      }
      lockdown[key] = value;
    }
  }

  // Omit absent arrays rather than replacing SEB's default prohibited processes
  // with an empty list. Preserve process order within the approved profile.
  return {
    ...(permitted.size ? { permittedProcesses: [...permitted.values()] } : {}),
    ...(prohibited.size ? { prohibitedProcesses: [...prohibited.values()] } : {}),
    ...lockdown
  };
}
