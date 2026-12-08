import { useEffect, useState } from "react";
import { RefreshCw, ShieldCheck } from "lucide-react";
import { errorMessage, requestJson } from "../../lib/api.js";
import { t } from "../../lib/i18n.js";

type PilotPolicy = "required" | "optional" | "blocked";
interface PilotState {
  policy: PilotPolicy | null;
  courseIds: string[];
  allCourses: boolean;
}

export function NativeApplicationPilotPanel({ authToken }: { authToken?: string }) {
  const [state, setState] = useState<PilotState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const endpoint = "/api/admin/native-applications/pilot";
  useEffect(() => {
    let current = true;
    requestJson(endpoint)
      .then((body) => {
        if (current)
          setState({ policy: body.policy, courseIds: body.courseIds || [], allCourses: body.allCourses === true });
      })
      .catch((value) => {
        if (current) setError(errorMessage(value, t("admin.nativePilot.error")));
      });
    return () => {
      current = false;
    };
  }, []);

  async function perform(path: string, method: "GET" | "POST" | "PUT", policy?: PilotPolicy) {
    setBusy(true);
    setError("");
    setConfirmed(false);
    try {
      const body = await requestJson(endpoint + path, {
        method,
        ...(method !== "GET"
          ? {
              headers: new Headers({
                "content-type": "application/json",
                ...(authToken ? { "x-auth-token": authToken } : {})
              })
            }
          : {}),
        ...(policy ? { body: JSON.stringify({ policy, confirmNoActiveAssessments: confirmed }) } : {})
      });
      setState({ policy: body.policy, courseIds: body.courseIds || [], allCourses: body.allCourses === true });
      setConfirmed(false);
    } catch (value) {
      setError(errorMessage(value, t("admin.nativePilot.error")));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="work-surface admin-settings-surface" aria-label={t("admin.nativePilot.title")}>
      <div className="admin-page-heading">
        <div>
          <h2>
            <ShieldCheck size={18} /> {t("admin.nativePilot.title")}
          </h2>
          <p>{t("admin.nativePilot.description")}</p>
        </div>
        <button
          className="icon-button"
          type="button"
          disabled={busy}
          title={t("admin.refreshDashboard")}
          onClick={() => void perform("", "GET")}
        >
          <RefreshCw size={17} />
        </button>
      </div>
      {error && (
        <div className="notice error" role="alert">
          {error}
        </div>
      )}
      {state && (
        <div className="settings-section">
          <strong>Zoom Workplace — Windows · 1</strong>
          <p>
            {state.policy === "required"
              ? t("admin.nativePilot.required")
              : state.policy === "blocked"
                ? t("admin.nativePilot.blocked")
                : state.policy === "optional"
                  ? t("admin.nativePilot.optional")
                  : t("admin.nativePilot.uninitialized")}
          </p>
          {state.allCourses && <p>{t("admin.nativePilot.allCourses")}</p>}
          <p>
            {state.courseIds.length
              ? `${t("admin.nativePilot.courses")}: ${state.courseIds.join(", ")}`
              : t("admin.nativePilot.inactive")}
          </p>
          <label className="native-confirmation">
            <input
              type="checkbox"
              checked={confirmed}
              disabled={busy}
              onChange={(event) => setConfirmed(event.target.checked)}
            />
            <span>{t("admin.nativePilot.confirm")}</span>
          </label>
          <div className="button-row">
            {!state.policy ? (
              <button
                className="button primary compact"
                type="button"
                disabled={busy || !confirmed}
                onClick={() => void perform("/initialize", "POST")}
              >
                {t("admin.nativePilot.initialize")}
              </button>
            ) : (
              <>
                <button
                  className="button secondary compact"
                  type="button"
                  disabled={busy || !confirmed || state.policy === "required"}
                  onClick={() => void perform("/zoom", "PUT", "required")}
                >
                  {t("admin.nativePilot.enable")}
                </button>
                <button
                  className="button secondary compact"
                  type="button"
                  disabled={busy || !confirmed || state.policy === "optional"}
                  onClick={() => void perform("/zoom", "PUT", "optional")}
                >
                  {t("admin.nativePilot.makeOptional")}
                </button>
                <button
                  className="button secondary compact"
                  type="button"
                  disabled={busy || !confirmed || state.policy === "blocked"}
                  onClick={() => void perform("/zoom", "PUT", "blocked")}
                >
                  {t("admin.nativePilot.disable")}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
