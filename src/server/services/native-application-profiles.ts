import type {
  NativeApplicationProfile,
  SebPermittedProcess,
  SebProhibitedProcessOverride
} from "../../shared/models/native-applications.js";

/**
 * UTPL - Permitted applications for remote supervision.
 * Windows proof of concept.
 */
const ZOOM_PERMITTED_PROCESSES: readonly SebPermittedProcess[] = [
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
];

/**
 * UTPL - Override the default prohibition of Zoom
 * for supervised assessments only.
 */
const ZOOM_PROHIBITED_PROCESS_OVERRIDES: readonly SebProhibitedProcessOverride[] = [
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
];

// Trusted built-in profile; no request or database data is accepted in alpha.1.
export const ZOOM_APPLICATION_PROFILE: NativeApplicationProfile = {
  id: "zoom-workplace",
  revision: 1,
  status: "approved",
  permittedProcesses: ZOOM_PERMITTED_PROCESSES,
  prohibitedProcessOverrides: ZOOM_PROHIBITED_PROCESS_OVERRIDES,
  lockdown: { createNewDesktop: false, killExplorerShell: true, allowScreenSharing: true }
};

export const DEFAULT_NATIVE_APPLICATION_PROFILES: readonly NativeApplicationProfile[] = [ZOOM_APPLICATION_PROFILE];
