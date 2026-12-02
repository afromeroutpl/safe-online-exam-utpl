import { t } from "../../lib/i18n.js";
import { formatMessage } from "../../lib/i18n-format.js";
import { AlertCircle, ArrowLeft, ExternalLink, Shield, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import clsx from "clsx";
import {
  apiErrorDetail,
  clientRequestError,
  errorMessage,
  onboardingRecovery,
  persistStudentReadinessPromptDismissal,
  requestJson,
  safeSameOriginNavigationTarget
} from "../../lib/api.js";
import { MessagePage } from "../../components/feedback.js";
import { SebSetupCheckDialog } from "./setup-check.js";

import { SebLaunchHandoffPurpose, SebLaunchMode } from "../../types.js";

const SEB_OFFICIAL_DOWNLOAD_URL = "https://safeexambrowser.org/download_en.html";

const SEB_LAUNCH_RECOVERY_DELAY_MS = 5_000;

const SEB_LAUNCH_HANDOFF_STORAGE_PREFIX = "safe-online-exam:seb-launch:";

export function SebDownloadPage({ data }: { data: Record<string, any> }) {
  const [showSetupCheck, setShowSetupCheck] = useState(false);
  const [readinessRecommended, setReadinessRecommended] = useState(
    data.readinessRecommended === true || data.showReadinessPrompt === true
  );
  const courseReturnUrl = safeBrowserReturnUrl(data.browserReturnUrl) || "/";
  return (
    <>
      <MessagePage
        icon={<Shield />}
        title={t("seb.requiredTitle")}
        message={readinessRecommended ? t("seb.optionalCheckBeforeExam") : t("seb.openAssessmentHelp")}
        action={
          <>
            <ReturnToCourseButton returnUrl={courseReturnUrl} />
            <button className="button secondary" type="button" onClick={() => setShowSetupCheck(true)}>
              <ShieldCheck size={16} /> {readinessRecommended ? t("seb.recommendedCheck") : t("seb.setupCheck")}
            </button>
            <SebLaunchButton
              grantUrl={data.configGrantUrl}
              token={data.configGrantToken}
              label={t("seb.openBrowser")}
              browserReturnUrl={courseReturnUrl}
            />
          </>
        }
      />
      {showSetupCheck && (
        <SebSetupCheckDialog
          launchUrl={data.setupCheckLaunchUrl || "/seb/check/config.seb"}
          readinessUrl={data.sessionReadinessUrl || "/api/seb/session-readiness"}
          authToken={data.configGrantToken}
          browserReturnUrl={courseReturnUrl}
          onClose={() => setShowSetupCheck(false)}
          onCompleted={async () => {
            await persistStudentReadinessPromptDismissal(data.configGrantToken).catch(() => undefined);
            setReadinessRecommended(false);
          }}
        />
      )}
    </>
  );
}

export function SebLaunchButton({
  grantUrl,
  token,
  label,
  browserReturnUrl,
  handoffPurpose = "assessment"
}: {
  grantUrl?: string;
  token?: string;
  label: string;
  browserReturnUrl?: string;
  handoffPurpose?: SebLaunchHandoffPurpose;
}) {
  const [launching, setLaunching] = useState(false);
  const [openingHandoff, setOpeningHandoff] = useState(false);
  const [error, setError] = useState("");

  const launch = async () => {
    if (!grantUrl || !token || launching) {
      setError(t("seb.reopenFromCanvas"));
      return;
    }
    let handoffStarted = false;
    setLaunching(true);
    setOpeningHandoff(false);
    setError("");
    try {
      const payload = await requestJson(grantUrl, {
        method: "POST",
        credentials: "same-origin",
        headers: { accept: "application/json", "content-type": "application/json", "x-auth-token": token },
        body: JSON.stringify({ handoffPurpose })
      });
      if (typeof payload.sebLaunchUrl !== "string" || !/^sebs?:\/\//iu.test(payload.sebLaunchUrl)) {
        throw clientRequestError(
          typeof payload.error_code === "string" ? payload.error_code : undefined,
          undefined,
          apiErrorDetail(payload.message)
        );
      }
      setOpeningHandoff(true);
      const serverHandoffUrl = safeSameOriginNavigationTarget(payload.handoffUrl, "");
      if (serverHandoffUrl) {
        window.location.assign(serverHandoffUrl);
      } else {
        queueSebLaunchHandoff(
          payload.sebLaunchUrl,
          safeBrowserReturnUrl(browserReturnUrl) || "/",
          handoffPurpose,
          resolveSebLaunchMode(payload.launchMode)
        );
      }
      handoffStarted = true;
    } catch (launchError) {
      const recovery = onboardingRecovery(launchError, "student");
      setError(recovery?.message || errorMessage(launchError, t("seb.prepareQuizFailed")));
    } finally {
      if (!handoffStarted) {
        setLaunching(false);
        setOpeningHandoff(false);
      }
    }
  };

  return (
    <span>
      <button className="button primary" type="button" disabled={launching} onClick={() => void launch()}>
        <ExternalLink size={16} />
        {launching ? (openingHandoff ? t("seb.openingBrowserProgress") : t("seb.preparing")) : label}
      </button>
      {error && (
        <span className="field-error" role="alert">
          {error}
        </span>
      )}
    </span>
  );
}

export function queueSebLaunchHandoff(
  sebLaunchUrl: string,
  returnUrl: string,
  purpose: SebLaunchHandoffPurpose = "assessment",
  launchMode: SebLaunchMode = "protocol"
): void {
  const handoffKey = window.crypto.randomUUID();

  window.sessionStorage.setItem(
    `${SEB_LAUNCH_HANDOFF_STORAGE_PREFIX}${handoffKey}`,
    JSON.stringify({
      sebLaunchUrl,
      returnUrl,
      purpose,
      launchMode
    })
  );

  window.location.assign(`/seb/launch-handoff?key=${encodeURIComponent(handoffKey)}`);
}

export function SebLaunchingHandoffPage({ data = {} }: { data?: Record<string, any> }) {
  const [handoff] = useState(() => resolveSebLaunchHandoff(data));

  useEffect(() => {
    if (!handoff.storageKey) return;
    try {
      window.sessionStorage.removeItem(handoff.storageKey);
    } catch {
      // The launch data is already stable in component state. Storage cleanup
      // is best-effort and must not replace a valid one-time handoff with the
      // unavailable page.
    }
  }, [handoff.storageKey]);

  if (!handoff.launch) {
    return <SebLaunchHandoffUnavailablePage returnUrl={safeBrowserReturnUrl(data.browserReturnUrl) || "/"} />;
  }

  return <SebLaunchingPage data={handoff.launch} />;
}

function resolveSebLaunchHandoff(data: Record<string, any>): {
  storageKey: string | null;
  launch: {
    sebLaunchUrl: string;
    browserReturnUrl: string;
    launchPurpose: SebLaunchHandoffPurpose;
    launchMode: SebLaunchMode;
  } | null;
} {
  if (typeof data.sebLaunchUrl === "string" && /^sebs?:\/\//iu.test(data.sebLaunchUrl)) {
    return {
      storageKey: null,
      launch: {
        sebLaunchUrl: data.sebLaunchUrl,
        browserReturnUrl: typeof data.browserReturnUrl === "string" ? data.browserReturnUrl : "",
        launchPurpose: isSebLaunchHandoffPurpose(data.launchPurpose) ? data.launchPurpose : "assessment",
        launchMode: resolveSebLaunchMode(data.launchMode)
      }
    };
  }

  const handoffKey = new URLSearchParams(window.location.search).get("key");

  if (!handoffKey) {
    return {
      storageKey: null,
      launch: null
    };
  }

  const storageKey = `${SEB_LAUNCH_HANDOFF_STORAGE_PREFIX}${handoffKey}`;

  try {
    const stored = window.sessionStorage.getItem(storageKey);

    const launch = stored
      ? (JSON.parse(stored) as {
          sebLaunchUrl?: unknown;
          returnUrl?: unknown;
          purpose?: unknown;
          launchMode?: unknown;
        })
      : null;

    if (typeof launch?.sebLaunchUrl !== "string" || !/^sebs?:\/\//iu.test(launch.sebLaunchUrl)) {
      return {
        storageKey,
        launch: null
      };
    }

    return {
      storageKey,
      launch: {
        sebLaunchUrl: launch.sebLaunchUrl,
        browserReturnUrl: typeof launch.returnUrl === "string" ? launch.returnUrl : "",
        launchPurpose: isSebLaunchHandoffPurpose(launch.purpose) ? launch.purpose : "assessment",
        launchMode: resolveSebLaunchMode(launch.launchMode)
      }
    };
  } catch {
    return {
      storageKey,
      launch: null
    };
  }
}

function SebLaunchHandoffUnavailablePage({ returnUrl }: { returnUrl: string }) {
  return (
    <MessagePage
      icon={<AlertCircle />}
      title={t("seb.launchEnded")}
      message={t("seb.launchEndedHelp")}
      action={<ReturnToCourseButton returnUrl={returnUrl} primary />}
    />
  );
}

export function SebLaunchingPage({ data }: { data: Record<string, any> }) {
  const sebLaunchUrl = typeof data.sebLaunchUrl === "string" ? data.sebLaunchUrl : "";

  const returnUrl = typeof data.browserReturnUrl === "string" ? data.browserReturnUrl : "";

  const launchMode = data.launchPurpose === "setup-check" ? "protocol" : resolveSebLaunchMode(data.launchMode);

  const isDownload = launchMode === "download";

  const downloadUrl = isDownload ? sebConfigurationDownloadUrl(sebLaunchUrl) : null;

  const retryUrl = freshSebLaunchPath(sebLaunchUrl);

  const presentation = sebLaunchPresentation(data.launchPurpose);

  const { showRecovery, startLaunchRecovery } = useSebLaunchRecovery();

  const dispatchedLaunch = useRef<string | null>(null);

  useEffect(() => {
    if (!/^sebs?:\/\//iu.test(sebLaunchUrl)) {
      return;
    }

    if (isDownload && !downloadUrl) {
      return;
    }

    const target = isDownload ? downloadUrl! : sebLaunchUrl;

    if (dispatchedLaunch.current === target) {
      return;
    }

    dispatchedLaunch.current = target;

    if (!isDownload) {
      startLaunchRecovery();
    }

    window.location.assign(target);
  }, [sebLaunchUrl, isDownload, downloadUrl, startLaunchRecovery]);

  return (
    <MessagePage
      icon={<Shield />}
      title={isDownload ? t("seb.downloadTitle") : presentation.title}
      message={isDownload ? (downloadUrl ? t("seb.downloadHelp") : t("seb.downloadFailed")) : presentation.message}
      action={
        <div className="seb-launch-action-stack">
          <div className="seb-launch-action-buttons">
            {returnUrl && <ReturnToCourseButton returnUrl={returnUrl} primary />}

            {isDownload && downloadUrl && retryUrl && (
              <a className="button secondary" href={retryUrl}>
                <ExternalLink size={16} />
                {t("seb.downloadAgain")}
              </a>
            )}

            {!isDownload && sebLaunchUrl && (
              <a
                className="button secondary"
                href={retryUrl || sebLaunchUrl}
                onClick={retryUrl ? undefined : startLaunchRecovery}
              >
                <ExternalLink size={16} />
                {retryUrl ? t("seb.newLaunch") : t("seb.tryOpeningAgain")}
              </a>
            )}
          </div>

          {!isDownload && (
            <SebLaunchRecoveryNotice
              visible={showRecovery}
              placement="launch-page"
              nextStep={presentation.recoveryNextStep}
            />
          )}
        </div>
      }
    />
  );
}

function freshSebLaunchPath(launchUrl: string): string | null {
  try {
    const url = new URL(launchUrl);
    const match = url.pathname.match(/^\/seb\/config\/([^/]+)\/([^/]+)\.seb$/u);
    return match && url.searchParams.has("grant") ? `/seb/relaunch/${match[1]}/${match[2]}` : null;
  } catch {
    return null;
  }
}

function isSebLaunchHandoffPurpose(value: unknown): value is SebLaunchHandoffPurpose {
  return value === "assessment" || value === "setup-check" || value === "student-list";
}

function resolveSebLaunchMode(value: unknown): SebLaunchMode {
  return value === "download" ? "download" : "protocol";
}

function sebConfigurationDownloadUrl(launchUrl: string): string | null {
  try {
    if (!/^sebs?:\/\//iu.test(launchUrl)) {
      return null;
    }

    const url = new URL(launchUrl.replace(/^sebs:\/\//iu, "https://").replace(/^seb:\/\//iu, "http://"));

    if (
      url.origin !== window.location.origin ||
      url.username ||
      url.password ||
      !/^\/seb\/config\/[^/]+\/[^/]+\.seb$/u.test(url.pathname) ||
      !url.searchParams.get("grant")
    ) {
      return null;
    }

    return url.href;
  } catch {
    return null;
  }
}

function sebLaunchPresentation(purpose: unknown): {
  title: string;
  message: string;
  recoveryNextStep: string;
} {
  if (purpose === "student-list") {
    return {
      title: t("seb.openingQuiz"),
      message: t("seb.openingSelectedQuizHelp"),
      recoveryNextStep: t("seb.recoveryStudentList")
    };
  }
  if (purpose === "setup-check") {
    return {
      title: t("seb.openingBrowser"),
      message: t("seb.openingCheckHelp"),
      recoveryNextStep: t("seb.recoverySetupCheck")
    };
  }
  if (purpose === "assessment") {
    return {
      title: t("seb.openingBrowser"),
      message: t("seb.openingAssessmentHelp"),
      recoveryNextStep: t("seb.recoveryAssessment")
    };
  }
  return {
    title: t("seb.openingBrowser"),
    message: t("seb.openingGenericHelp"),
    recoveryNextStep: t("seb.recoveryGeneric")
  };
}

function ReturnToCourseButton({ returnUrl, primary = false }: { returnUrl: string; primary?: boolean }) {
  const safeReturnUrl = safeBrowserReturnUrl(returnUrl) || "/";
  return (
    <button
      className={clsx("button", primary ? "primary" : "secondary")}
      type="button"
      onClick={() => window.location.replace(safeReturnUrl)}
    >
      <ArrowLeft size={16} /> {t("seb.returnToCourse")}
    </button>
  );
}

function safeBrowserReturnUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 4_096) return null;
  try {
    const url = new URL(value, window.location.origin);
    return (url.protocol === "http:" || url.protocol === "https:") && !url.username && !url.password
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}

function useSebLaunchRecovery() {
  const [showRecovery, setShowRecovery] = useState(false);
  const recoveryTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (recoveryTimeoutRef.current !== null) {
        window.clearTimeout(recoveryTimeoutRef.current);
      }
    };
  }, []);

  const startLaunchRecovery = useCallback(() => {
    if (recoveryTimeoutRef.current !== null) {
      window.clearTimeout(recoveryTimeoutRef.current);
    }
    setShowRecovery(false);
    recoveryTimeoutRef.current = window.setTimeout(() => {
      recoveryTimeoutRef.current = null;
      setShowRecovery(true);
    }, SEB_LAUNCH_RECOVERY_DELAY_MS);
  }, []);

  return { showRecovery, startLaunchRecovery };
}

function SebLaunchRecoveryNotice({
  visible,
  nextStep = t("seb.recoveryInline"),
  placement = "inline"
}: {
  visible: boolean;
  nextStep?: string;
  placement?: "inline" | "dialog" | "launch-page";
}) {
  if (!visible) return null;
  return (
    <div className={clsx("seb-launch-recovery", `seb-launch-recovery--${placement}`)} role="status">
      <div className="seb-launch-recovery-copy">
        <span className="seb-launch-recovery-icon" aria-hidden="true">
          <ShieldCheck size={17} />
        </span>
        <div>
          <strong>{t("seb.needBrowser")}</strong>
          <p>{formatMessage("seb.recoveryHelp", { nextStep })}</p>
        </div>
      </div>
      <a
        className="button secondary small seb-launch-download-link"
        href={SEB_OFFICIAL_DOWNLOAD_URL}
        target="_blank"
        rel="noopener noreferrer"
        referrerPolicy="no-referrer"
      >
        <ExternalLink size={15} /> {t("seb.downloadBrowser")}
      </a>
    </div>
  );
}
