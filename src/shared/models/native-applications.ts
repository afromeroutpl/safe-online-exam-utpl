// Alpha.1 models trusted Windows profiles only. Do not deserialize arbitrary
// administrative or student input into these types without runtime validation.
export interface SebPermittedProcess {
  active: true;
  os: 1;
  title: string;
  description: string;
  executable: string;
  originalName: string;
  path: string;
  identifier: string;
  windowHandlingProcess: string;
  autostart: boolean;
  runInBackground: boolean;
  iconInTaskbar: boolean;
  allowUserToChooseApp: false;
  strongKill: boolean;
  arguments: readonly never[];
}

export interface SebProhibitedProcessOverride {
  active: false;
  currentUser: boolean;
  description: string;
  executable: string;
  identifier: string;
  originalName: string;
  os: 1;
  strongKill: boolean;
  user: string;
}

export interface NativeApplicationLockdown {
  createNewDesktop?: boolean;
  killExplorerShell?: boolean;
  allowScreenSharing?: boolean;
}

export interface NativeApplicationProfile {
  id: string;
  revision: number;
  status: "draft" | "testing" | "approved" | "retired";
  permittedProcesses: readonly SebPermittedProcess[];
  prohibitedProcessOverrides: readonly SebProhibitedProcessOverride[];
  lockdown: NativeApplicationLockdown;
}

export interface ResolvedNativeApplicationPolicy extends NativeApplicationLockdown {
  permittedProcesses?: SebPermittedProcess[];
  prohibitedProcesses?: SebProhibitedProcessOverride[];
}
