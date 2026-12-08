import { useEffect, useState } from "react";
import { actionHeaders, errorMessage, requestJson } from "../../lib/api.js";
import { t } from "../../lib/i18n.js";

type Selection = "inherit" | "selected" | "excluded";
interface SelectionView {
  policy: "required" | "optional" | "blocked" | null;
  course: Selection;
  assessment: Selection;
  enabled: boolean;
}

export function NativeApplicationSelectionPanel({
  courseId,
  authToken,
  items
}: {
  courseId: string;
  authToken?: string;
  items: readonly { id: string; title: string }[];
}) {
  const [contentId, setContentId] = useState("");
  const [view, setView] = useState<SelectionView | null>(null);
  const [selection, setSelection] = useState<Selection>("inherit");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const endpoint = `/api/quizzes/course/${encodeURIComponent(courseId)}/native-applications`;
  useEffect(() => {
    let active = true;
    setView(null);
    setError("");
    setSaved(false);
    setConfirmed(false);
    requestJson(`${endpoint}?contentId=${encodeURIComponent(contentId)}`)
      .then((body) => {
        if (!active) return;
        const result = body as unknown as SelectionView;
        setView(result);
        setSelection(contentId ? result.assessment : result.course);
      })
      .catch((value) => {
        if (active) setError(errorMessage(value, t("instructor.nativeSelection.error")));
      });
    return () => {
      active = false;
    };
  }, [endpoint, contentId]);
  async function save() {
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      const body = await requestJson(endpoint, {
        method: "PUT",
        headers: { "content-type": "application/json", ...actionHeaders(authToken) },
        body: JSON.stringify({ contentId, selection, confirmNoActiveAssessments: confirmed })
      });
      const result = body as unknown as SelectionView;
      setView(result);
      setSelection(contentId ? result.assessment : result.course);
      setConfirmed(false);
      setSaved(true);
    } catch (value) {
      setError(errorMessage(value, t("instructor.nativeSelection.error")));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="work-surface settings-section" aria-label={t("instructor.nativeSelection.title")}>
      <h2>{t("instructor.nativeSelection.title")}</h2>
      <label>
        {t("admin.assessments")}{" "}
        <select value={contentId} disabled={busy} onChange={(event) => setContentId(event.target.value)}>
          <option value="">{t("instructor.nativeSelection.course")}</option>
          {items.map((item) => (
            <option key={item.id} value={item.id}>
              {item.title}
            </option>
          ))}
        </select>
      </label>
      {error && (
        <div className="notice error" role="alert">
          {error}
        </div>
      )}
      {saved && <p role="status">{t("instructor.nativeSelection.saved")}</p>}
      {view && (
        <>
          <p>
            <strong>Zoom Workplace</strong> —{" "}
            {view.policy === "required"
              ? t("admin.nativePilot.required")
              : view.policy === "blocked"
                ? t("admin.nativePilot.blocked")
                : view.policy === "optional"
                  ? t("admin.nativePilot.optional")
                  : t("admin.nativePilot.uninitialized")}
          </p>
          <p>{view.enabled ? t("instructor.nativeSelection.enabled") : t("instructor.nativeSelection.disabled")}</p>
          {view.policy === "optional" && (
            <>
              <select
                aria-label="Zoom Workplace"
                value={selection}
                disabled={busy}
                onChange={(event) => {
                  setSelection(event.target.value as Selection);
                  setConfirmed(false);
                }}
              >
                <option value="inherit">{t("instructor.nativeSelection.inherit")}</option>
                <option value="selected">{t("instructor.nativeSelection.selected")}</option>
                <option value="excluded">{t("instructor.nativeSelection.excluded")}</option>
              </select>
              <label>
                <input
                  type="checkbox"
                  checked={confirmed}
                  disabled={busy}
                  onChange={(event) => setConfirmed(event.target.checked)}
                />{" "}
                {t("admin.nativePilot.confirm")}
              </label>
              <button
                type="button"
                className="button primary compact"
                disabled={busy || !confirmed}
                onClick={() => void save()}
              >
                {t("instructor.nativeSelection.save")}
              </button>
            </>
          )}
        </>
      )}
    </section>
  );
}
