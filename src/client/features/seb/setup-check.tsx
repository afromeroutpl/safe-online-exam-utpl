import { t } from "../../lib/i18n.js";
import { KeyRound, LogOut, PlayCircle, ShieldCheck, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import {
  actionHeaders,
  apiErrorDetail,
  clientRequestError,
  errorMessage,
  requestJson,
  safeSameOriginNavigationTarget
} from "../../lib/api.js";
import { useDialogInitialFocus, useEscapeToClose } from "../../hooks/dialog.js";
import { queueSebLaunchHandoff } from "./launch.js";
import { detectSebRuntime, readSebConfigKeyHash } from "../../lib/seb-runtime.js";
import { SetupCheckItem, SetupCheckStatus } from "../../types.js";

export function SebSetupCheckDialog({
  launchUrl,
  readinessUrl,
  authToken,
  browserReturnUrl,
  reconnectUrl = "/api/student-session-authorize",
  onClose,
  onCompleted
}: {
  launchUrl: string;
  readinessUrl: string;
  authToken?: string;
  browserReturnUrl?: string;
  reconnectUrl?: string;
  onClose: () => void;
  onCompleted?: () => Promise<void>;
}) {
  useEscapeToClose(onClose);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  useDialogInitialFocus(closeButtonRef);
  const [checking, setChecking] = useState(false);
  const [openingHandoff, setOpeningHandoff] = useState(false);
  const [error, setError] = useState("");
  const [reconnectRequired, setReconnectRequired] = useState(false);

  const launchCheck = async () => {
    if (checking) return;
    let handoffStarted = false;
    setChecking(true);
    setOpeningHandoff(false);
    setError("");
    setReconnectRequired(false);
    try {
      const result = await requestJson(readinessUrl, {
        method: "POST",
        headers: { ...actionHeaders(authToken), "content-type": "application/json" },
        body: JSON.stringify({})
      });
      if (!result.success) {
        throw clientRequestError(
          typeof result.error_code === "string" ? result.error_code : undefined,
          undefined,
          apiErrorDetail(result.message)
        );
      }
      try {
        await onCompleted?.();
      } catch {
        // Reminder persistence is independent from the setup check and must
        // never prevent a student from opening it.
      }
      setOpeningHandoff(true);
      const serverHandoffUrl = safeSameOriginNavigationTarget(result.handoffUrl, "");
      if (serverHandoffUrl) {
        window.location.assign(serverHandoffUrl);
      } else {
        queueSebLaunchHandoff(launchUrl, browserReturnUrl || "/", "setup-check");
      }
      handoffStarted = true;
    } catch (launchError) {
      if ((launchError as { code?: unknown }).code === "CANVAS_SESSION_AUTHORIZATION_REQUIRED") {
        setError(t("seb.renewBeforeCheck"));
        setReconnectRequired(true);
        return;
      }
      setError(errorMessage(launchError, t("seb.connectionUnverified")));
    } finally {
      if (!handoffStarted) {
        setChecking(false);
        setOpeningHandoff(false);
      }
    }
  };

  return (
    <div className="dialog-backdrop" role="presentation">
      <section
        className="dialog setup-check-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="setup-check-title"
      >
        <header className="dialog-header">
          <div>
            <span className="section-kicker">{t("seb.deviceSetup")}</span>
            <h2 id="setup-check-title">{t("seb.checkTitle")}</h2>
          </div>
          <button
            ref={closeButtonRef}
            className="icon-button"
            type="button"
            onClick={onClose}
            title={t("seb.closeCheck")}
            aria-label={t("seb.closeCheck")}
          >
            <X size={17} />
          </button>
        </header>
        <div className="setup-check-intro">
          <p>{t("seb.checkIntro")}</p>
          <div className="instruction-list">
            <div>
              <strong>1</strong>
              <span>
                {t("seb.certificatePasswordPrompt")} <b>{t("seb.alwaysAllow")}</b>.
              </span>
            </div>
            <div>
              <strong>2</strong>
              <span>{t("seb.checkBrowserPrompt")}</span>
            </div>
            <div>
              <strong>3</strong>
              <span>{t("seb.checkKeepOpen")}</span>
            </div>
            <div>
              <strong>4</strong>
              <span>{t("seb.checkFinishInstruction")}</span>
            </div>
          </div>
        </div>
        <footer className="dialog-actions">
          <button className="button secondary" onClick={onClose}>
            {t("common.cancel")}
          </button>
          <button className="button primary" type="button" disabled={checking} onClick={() => void launchCheck()}>
            <PlayCircle size={16} />
            {checking
              ? openingHandoff
                ? t("seb.openingBrowserProgress")
                : t("seb.checkingCanvas")
              : t("seb.launchCheck")}
          </button>
        </footer>
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        {reconnectRequired && (
          <button className="button secondary" type="button" onClick={() => window.location.assign(reconnectUrl)}>
            <KeyRound size={16} /> {t("seb.reconnectCanvas")}
          </button>
        )}
      </section>
    </div>
  );
}

export function SebSetupCheckPage({ data }: { data: Record<string, any> }) {
  const [checks, setChecks] = useState<SetupCheckItem[]>([
    {
      id: "config-opened",
      label: t("seb.checkConfigOpened"),
      detail: data.configEncryptionEnabled ? t("seb.checkEncryptedOpened") : t("seb.checkUnencryptedOpened"),
      status: "pending"
    },
    {
      id: "seb-runtime",
      label: t("seb.checkRuntimeLabel"),
      detail: t("seb.checkRuntimePending"),
      status: "pending"
    },
    {
      id: "storage",
      label: t("seb.checkStorageLabel"),
      detail: t("seb.checkStoragePending"),
      status: "pending"
    },
    {
      id: "connectivity",
      label: t("seb.checkConnectivityLabel"),
      detail: t("seb.checkConnectivityPending"),
      status: "pending"
    },
    {
      id: "config-key",
      label: t("seb.checkConfigKeyLabel"),
      detail: t("seb.checkConfigKeyPending"),
      status: "pending"
    }
  ]);

  const updateCheck = (id: string, status: SetupCheckStatus, detail: string) => {
    setChecks((current) => current.map((check) => (check.id === id ? { ...check, status, detail } : check)));
  };

  useEffect(() => {
    let cancelled = false;
    const update = (id: string, status: SetupCheckStatus, detail: string) => {
      if (!cancelled) {
        updateCheck(id, status, detail);
      }
    };

    void (async () => {
      update(
        "config-opened",
        "pass",
        data.configEncryptionEnabled ? t("seb.checkEncryptedLoaded") : t("seb.checkUnencryptedLoaded")
      );

      const sebDetected = detectSebRuntime();
      update(
        "seb-runtime",
        sebDetected ? "pass" : "fail",
        sebDetected ? t("seb.checkRuntimePassed") : t("seb.checkRuntimeFailed")
      );

      try {
        const key = `seb-setup-check-${Date.now()}`;
        sessionStorage.setItem(key, "ok");
        const stored = sessionStorage.getItem(key);
        sessionStorage.removeItem(key);
        if (stored !== "ok") {
          throw new Error("Session storage round trip failed.");
        }
        update("storage", "pass", t("seb.checkStoragePassed"));
      } catch {
        update("storage", "fail", t("seb.checkStorageFailed"));
      }

      try {
        const response = await fetch("/health", { credentials: "same-origin" });
        const health = (await response.json()) as { status?: string };
        if (!response.ok || health.status !== "UP") {
          throw new Error("Health check failed.");
        }
        update("connectivity", "pass", t("seb.checkConnectivityPassed"));
      } catch {
        update("connectivity", "fail", t("seb.checkConnectivityFailed"));
      }

      try {
        const configKeyHash = await readSebConfigKeyHash();
        if (!configKeyHash) {
          throw new Error("Config Key unavailable.");
        }
        const response = await fetch(data.proofUrl || "/api/seb/check-proof", {
          method: "POST",
          credentials: "include",
          headers: {
            accept: "application/json",
            "content-type": "application/json"
          },
          body: JSON.stringify({
            configKeyHash,
            url: window.location.href.split("#")[0]
          })
        });
        if (!response.ok) {
          throw new Error("Config Key proof rejected.");
        }
        update("config-key", "pass", t("seb.checkConfigKeyPassed"));
      } catch {
        update("config-key", "fail", t("seb.checkConfigKeyFailed"));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [data.configEncryptionEnabled, data.proofUrl]);

  const complete = checks.every((check) => check.status !== "pending");
  const passed = checks.every((check) => check.status === "pass");
  const quitUrl = data.quitUrl || "/seb/check/quit";

  return (
    <main className="message-shell">
      <section className="message-panel setup-check-panel">
        <div className={clsx("message-icon", passed && "success", complete && !passed && "error")}>
          <ShieldCheck size={22} />
        </div>
        <h1>{passed ? t("seb.checkReady") : t("seb.checkRunning")}</h1>
        <p>
          {passed
            ? data.configEncryptionEnabled
              ? t("seb.checkReadyHelp")
              : t("seb.checkReadyUnencryptedHelp")
            : t("seb.checkRunningHelp")}
        </p>
        <div className="check-list" role="list">
          {checks.map((check) => (
            <div className={clsx("check-row", check.status)} role="listitem" key={check.id}>
              <span className="check-status" aria-hidden="true" />
              <div>
                <strong>{check.label}</strong>
                <span>{check.detail}</span>
              </div>
            </div>
          ))}
        </div>
        <div className="message-actions">
          <a className={clsx("button", passed ? "primary" : "secondary")} id="sebSetupCheckQuitLink" href={quitUrl}>
            <LogOut size={16} /> {t("seb.quitBrowser")}
          </a>
        </div>
      </section>
    </main>
  );
}
