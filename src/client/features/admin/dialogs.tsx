import { t } from "../../lib/i18n.js";
import { formatMessage } from "../../lib/i18n-format.js";
import { AlertCircle, Calculator, ChevronDown, PlayCircle, Plus, RefreshCw, Save, Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import type { ExternalToolConfig } from "../../../shared/models.js";
import { EXTERNAL_TOOL_PRESETS } from "../../../shared/models.js";
import { actionHeaders, errorMessage, requestJson } from "../../lib/api.js";
import { useDialogInitialFocus, useEscapeToClose } from "../../hooks/dialog.js";
import {
  ToolAccessRuleEditor,
  externalToolsValidationMessage,
  isYouTubeVideoDefinition,
  toolStartUrlValidationMessage,
  youtubeVideoValidationMessage
} from "../exam-tools/index.js";
import { newToolAccessRule, newYoutubeVideoTool } from "../../lib/settings.js";
import { AdminCourseView, AdminTermView, AdminToolPresetView } from "../../types.js";

export function AdminConnectCoursesDialog({
  authToken,
  onClose,
  onConnected
}: {
  authToken?: string;
  onClose: () => void;
  onConnected: () => Promise<void>;
}) {
  useEscapeToClose(onClose);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  useDialogInitialFocus(closeButtonRef);
  const [terms, setTerms] = useState<AdminTermView[]>([]);
  const [termId, setTermId] = useState("");
  const [query, setQuery] = useState("");
  const [includeUnpublished, setIncludeUnpublished] = useState(true);
  const [courses, setCourses] = useState<Array<AdminCourseView & { connected?: boolean }>>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [directInput, setDirectInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [catalogReady, setCatalogReady] = useState(false);

  const loadCatalog = async (append = false, cursor?: string | null) => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        includeUnpublished: String(includeUnpublished),
        withEnrollments: "true"
      });
      if (termId) params.set("termId", termId);
      if (query.trim()) params.set("search", query.trim());
      if (cursor) params.set("cursor", cursor);
      const body = await requestJson(`/api/admin/course-catalog?${params.toString()}`);
      setCourses((current) => (append ? [...current, ...(body.courses || [])] : body.courses || []));
      setNextCursor(body.nextCursor || null);
    } catch (value) {
      setError(errorMessage(value, t("admin.catalogError")));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void requestJson("/api/admin/terms")
      .then((body) => {
        const values = (body.terms || []) as typeof terms;
        setTerms(values);
        setTermId(String(body.operationalTerm?.id || values[0]?.id || ""));
      })
      .catch(() => undefined)
      .finally(() => setCatalogReady(true));
  }, []);

  useEffect(() => {
    if (!catalogReady) return;
    const timer = window.setTimeout(() => void loadCatalog(false), 350);
    return () => window.clearTimeout(timer);
  }, [catalogReady, query, termId, includeUnpublished]);

  const connect = async (courseIds?: string[]) => {
    setSaving(true);
    setError("");
    try {
      const body = await requestJson("/api/admin/courses/connect", {
        method: "POST",
        headers: { "content-type": "application/json", ...actionHeaders(authToken) },
        body: JSON.stringify(courseIds?.length ? { courseIds } : { input: directInput })
      });
      const failures = (body.results || []).filter((result: any) => result.success !== true);
      if (failures.length) {
        setError(
          failures
            .slice(0, 4)
            .map((failure: any) =>
              formatMessage("admin.connectFailureDetail", {
                id: failure.courseId,
                error: failure.error || t("admin.connectFailure")
              })
            )
            .join(" ")
        );
      }
      if (Number(body.connectedCount || 0) > 0) {
        await onConnected();
      }
    } catch (value) {
      setError(errorMessage(value, t("admin.connectError")));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="dialog-backdrop" role="presentation">
      <section
        className="dialog large admin-connect-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="connect-title"
      >
        <header className="dialog-header">
          <div>
            <span className="section-kicker">{t("admin.connections")}</span>
            <h2 id="connect-title">{t("admin.connectCanvas")}</h2>
          </div>
          <button
            ref={closeButtonRef}
            className="icon-button"
            type="button"
            onClick={onClose}
            aria-label={t("common.close")}
          >
            <X size={17} />
          </button>
        </header>
        <div className="admin-connect-filters">
          <label>
            {t("admin.term")}
            <select value={termId} onChange={(event) => setTermId(event.target.value)}>
              <option value="">{t("admin.allTerms")}</option>
              {terms.map((term) => (
                <option value={term.id} key={term.id}>
                  {term.name}
                </option>
              ))}
            </select>
          </label>
          <label className="admin-connect-search">
            {t("admin.searchActive")}
            <span className="search">
              <Search size={16} />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t("admin.catalogSearchPlaceholder")}
              />
            </span>
          </label>
          <label className="checkbox-line">
            <input
              type="checkbox"
              checked={includeUnpublished}
              onChange={(event) => setIncludeUnpublished(event.target.checked)}
            />
            {t("admin.includeUnpublished")}
          </label>
        </div>
        <div className="admin-connect-results">
          {courses.map((course) => (
            <label className={clsx("admin-connect-course", course.connected && "connected")} key={course.id}>
              <input
                type="checkbox"
                checked={selected.has(course.id)}
                disabled={course.connected}
                onChange={(event) =>
                  setSelected((current) => {
                    const next = new Set(current);
                    if (event.target.checked) next.add(course.id);
                    else next.delete(course.id);
                    return next;
                  })
                }
              />
              <span>
                <strong>{course.name}</strong>
                <small>
                  {course.courseCode || formatMessage("admin.courseId", { id: course.id })} ·{" "}
                  {course.termName || t("admin.noTerm")}
                </small>
              </span>
              {course.connected && <em>{t("admin.connected")}</em>}
            </label>
          ))}
          {loading && (
            <div className="admin-loading">
              <RefreshCw className="spin" size={17} /> {t("admin.loadingCatalog")}
            </div>
          )}
          {!loading && !courses.length && <div className="empty-line">{t("admin.noMatchingActive")}</div>}
          {nextCursor && (
            <button
              className="button secondary"
              type="button"
              disabled={loading}
              onClick={() => void loadCatalog(true, nextCursor)}
            >
              <ChevronDown size={15} /> {t("admin.loadMore")}
            </button>
          )}
        </div>
        <div className="admin-direct-connect">
          <strong>{t("admin.connectById")}</strong>
          <small>{t("admin.connectByIdHelp")}</small>
          <div>
            <textarea
              value={directInput}
              onChange={(event) => setDirectInput(event.target.value)}
              placeholder={"https://canvas.school.edu/courses/18492\n18493"}
            />
            <button
              className="button secondary"
              type="button"
              disabled={saving || !directInput.trim()}
              onClick={() => void connect()}
            >
              {t("admin.connectEntered")}
            </button>
          </div>
        </div>
        {error && (
          <div className="notice error" role="alert">
            <AlertCircle size={17} /> {error}
          </div>
        )}
        <footer className="dialog-actions">
          <button className="button secondary" type="button" onClick={onClose}>
            {t("common.cancel")}
          </button>
          <button
            className="button primary"
            type="button"
            disabled={saving || selected.size === 0}
            onClick={() => void connect([...selected])}
          >
            <Plus size={16} />{" "}
            {saving ? t("admin.connecting") : formatMessage("admin.connectSelected", { count: selected.size })}
          </button>
        </footer>
      </section>
    </div>
  );
}

export function AdminPresetRolloutDialog({
  preset,
  onClose,
  onApply
}: {
  preset: AdminToolPresetView;
  onClose: () => void;
  onApply: (assigned: boolean, all: boolean, courseIds: string[]) => Promise<void>;
}) {
  useEscapeToClose(onClose);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  useDialogInitialFocus(closeButtonRef);
  const [courses, setCourses] = useState<AdminCourseView[]>([]);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [assigned, setAssigned] = useState(true);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const loadAll = async () => {
      const values: AdminCourseView[] = [];
      let cursor: string | null = null;
      do {
        const params = new URLSearchParams({ limit: "50" });
        if (cursor) params.set("cursor", cursor);
        const body = await requestJson(`/api/admin/courses?${params.toString()}`);
        values.push(...(body.courses || []));
        cursor = body.nextCursor || null;
      } while (cursor && values.length < 2_000);
      setCourses(values);
      setLoading(false);
    };
    void loadAll().catch((value) => {
      setError(errorMessage(value, t("admin.connectedLoadError")));
      setLoading(false);
    });
  }, []);

  const visible = courses.filter((course) =>
    `${course.name} ${course.courseCode || ""} ${course.id}`.toLowerCase().includes(query.trim().toLowerCase())
  );
  const apply = async (all: boolean) => {
    setSaving(true);
    setError("");
    try {
      await onApply(assigned, all, [...selected]);
    } catch (value) {
      setError(errorMessage(value, t("admin.rolloutError")));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="dialog-backdrop" role="presentation">
      <section
        className="dialog large admin-rollout-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="rollout-title"
      >
        <header className="dialog-header">
          <div>
            <span className="section-kicker">{t("admin.institutionTool")}</span>
            <h2 id="rollout-title">{formatMessage("admin.assignNamed", { name: preset.name })}</h2>
          </div>
          <button
            ref={closeButtonRef}
            className="icon-button"
            type="button"
            onClick={onClose}
            aria-label={t("common.close")}
          >
            <X size={17} />
          </button>
        </header>
        <div className="admin-rollout-controls">
          <div className="segmented">
            <button className={clsx(assigned && "active")} type="button" onClick={() => setAssigned(true)}>
              {t("admin.assignAction")}
            </button>
            <button className={clsx(!assigned && "active")} type="button" onClick={() => setAssigned(false)}>
              {t("admin.removeAction")}
            </button>
          </div>
          <div className="search">
            <Search size={16} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("admin.filterConnected")}
            />
          </div>
        </div>
        <div className="admin-rollout-list">
          {visible.map((course) => (
            <label key={course.id} className="admin-connect-course">
              <input
                type="checkbox"
                checked={selected.has(course.id)}
                onChange={(event) =>
                  setSelected((current) => {
                    const next = new Set(current);
                    if (event.target.checked) next.add(course.id);
                    else next.delete(course.id);
                    return next;
                  })
                }
              />
              <span>
                <strong>{course.name}</strong>
                <small>{course.courseCode || formatMessage("admin.courseId", { id: course.id })}</small>
              </span>
              {preset.assignedCourseIds.includes(course.id) && <em>{t("admin.currentlyAssigned")}</em>}
            </label>
          ))}
          {loading && (
            <div className="admin-loading">
              <RefreshCw className="spin" size={17} /> {t("admin.loadingCatalog")}
            </div>
          )}
        </div>
        {error && (
          <div className="notice error" role="alert">
            <AlertCircle size={17} /> {error}
          </div>
        )}
        <footer className="dialog-actions admin-rollout-actions">
          <button className="button secondary" type="button" onClick={onClose}>
            {t("common.cancel")}
          </button>
          <button
            className="button secondary"
            type="button"
            disabled={saving || loading}
            onClick={() => void apply(true)}
          >
            {assigned ? t("admin.assignAll") : t("admin.removeAll")}
          </button>
          <button
            className="button primary"
            type="button"
            disabled={saving || selected.size === 0}
            onClick={() => void apply(false)}
          >
            {saving
              ? t("admin.applying")
              : formatMessage(assigned ? "admin.assignSelected" : "admin.removeSelected", { count: selected.size })}
          </button>
        </footer>
      </section>
    </div>
  );
}

export function AdminToolPresetDialog({
  preset,
  onClose,
  onSave
}: {
  preset?: AdminToolPresetView;
  onClose: () => void;
  onSave: (input: { name: string; description: string; tool: ExternalToolConfig }) => Promise<void>;
}) {
  useEscapeToClose(onClose);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  useDialogInitialFocus(closeButtonRef);
  const [name, setName] = useState(preset?.name || "");
  const [description, setDescription] = useState(preset?.description || "");
  const [tool, setTool] = useState<ExternalToolConfig>(
    preset?.tool || { id: "school-preset-template", label: "", url: "", enabled: false, allowedRules: [] }
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [showToolValidationErrors, setShowToolValidationErrors] = useState(false);
  const youtubeVideo = isYouTubeVideoDefinition(tool);
  const startUrlError = youtubeVideo
    ? youtubeVideoValidationMessage(tool.url, showToolValidationErrors)
    : toolStartUrlValidationMessage(tool.url, showToolValidationErrors);

  const save = async () => {
    setSaving(true);
    setError("");
    const toolError = externalToolsValidationMessage([tool]);
    if (toolError) {
      setShowToolValidationErrors(true);
      setError(formatMessage("admin.fixTool", { error: toolError }));
      setSaving(false);
      return;
    }
    try {
      await onSave({
        name,
        description,
        tool: {
          id: tool.id,
          label: name,
          url: tool.url,
          enabled: false,
          preset: tool.preset || null,
          allowedRules: tool.allowedRules || []
        }
      });
    } catch (value) {
      setError(errorMessage(value, t("admin.presetSaveError")));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="dialog-backdrop" role="presentation">
      <section className="dialog large" role="dialog" aria-modal="true" aria-labelledby="admin-preset-title">
        <header className="dialog-header">
          <div>
            <span className="section-kicker">{t("admin.schoolTool")}</span>
            <h2 id="admin-preset-title">
              {preset ? formatMessage("admin.editNamed", { name: preset.name }) : t("admin.createPreset")}
            </h2>
          </div>
          <button
            ref={closeButtonRef}
            className="icon-button"
            type="button"
            onClick={onClose}
            aria-label={t("admin.closePreset")}
          >
            <X size={17} />
          </button>
        </header>
        <div className="settings-stack">
          <section className="settings-section admin-preset-editor">
            <div className="admin-preset-templates">
              <strong>{t("admin.approvedTemplate")}</strong>
              <div>
                {EXTERNAL_TOOL_PRESETS.map((template) => (
                  <button
                    className="button secondary small"
                    type="button"
                    key={template.id}
                    onClick={() => {
                      setName(template.label);
                      setTool(structuredClone(template));
                    }}
                  >
                    <Calculator size={14} /> {template.label}
                  </button>
                ))}
                <button
                  className="button secondary small"
                  type="button"
                  onClick={() => {
                    setName("YouTube video");
                    setTool(newYoutubeVideoTool("school-preset-template"));
                  }}
                >
                  <PlayCircle size={14} /> {t("admin.youtubeVideo")}
                </button>
              </div>
            </div>
            <div className="tool-custom-fields">
              <label>
                {t("admin.presetName")}
                <input value={name} maxLength={80} onChange={(event) => setName(event.target.value)} />
              </label>
              <label>
                {youtubeVideo ? t("admin.videoLink") : t("admin.startPage")}
                <input
                  value={tool.url}
                  aria-invalid={!!startUrlError}
                  onChange={(event) => setTool((current) => ({ ...current, url: event.target.value }))}
                  placeholder={youtubeVideo ? t("admin.pasteVideo") : "https://www.desmos.com/calculator"}
                />
                <small>{youtubeVideo ? t("admin.videoHelp") : t("admin.startPageHelp")}</small>
                {startUrlError && <small className="field-error">{startUrlError}</small>}
              </label>
            </div>
            <label>
              {t("admin.teacherDescription")}
              <input
                value={description}
                maxLength={240}
                onChange={(event) => setDescription(event.target.value)}
                placeholder={t("admin.descriptionPlaceholder")}
              />
            </label>
            {!youtubeVideo && (
              <div className="tool-access-heading">
                <div>
                  <strong>{t("admin.extraPages")}</strong>
                  <small>{t("admin.extraPagesHelp")}</small>
                </div>
                <button
                  className="button secondary small"
                  type="button"
                  onClick={() =>
                    setTool((current) => ({
                      ...current,
                      allowedRules: [...(current.allowedRules || []), newToolAccessRule()]
                    }))
                  }
                >
                  <Plus size={14} /> {t("admin.addLocation")}
                </button>
              </div>
            )}
            <p className="tool-launch-url">
              <span>{youtubeVideo ? t("admin.videoPlayer") : t("admin.startPage")}</span>
              <code>{tool.url || t("admin.secureAddress")}</code>
            </p>
            {youtubeVideo ? (
              <p className="tool-blocked-note">{t("admin.videoRestriction")}</p>
            ) : (
              (tool.allowedRules || []).map((rule) => (
                <ToolAccessRuleEditor
                  key={rule.id}
                  rule={rule}
                  startUrl={tool.url}
                  showValidationErrors={showToolValidationErrors}
                  disabled={false}
                  onChange={(patch) =>
                    setTool((current) => ({
                      ...current,
                      allowedRules: (current.allowedRules || []).map((entry) =>
                        entry.id === rule.id ? { ...entry, ...patch } : entry
                      )
                    }))
                  }
                  onRemove={() =>
                    setTool((current) => ({
                      ...current,
                      allowedRules: (current.allowedRules || []).filter((entry) => entry.id !== rule.id)
                    }))
                  }
                />
              ))
            )}
          </section>
        </div>
        {error && (
          <div className="notice error" role="alert">
            <AlertCircle size={17} /> {error}
          </div>
        )}
        <footer className="dialog-actions">
          <button className="button secondary" type="button" onClick={onClose}>
            {t("common.cancel")}
          </button>
          <button
            className="button primary"
            type="button"
            disabled={saving || !name.trim() || !tool.url.trim()}
            onClick={() => void save()}
          >
            <Save size={16} /> {saving ? t("admin.saving") : t("admin.savePreset")}
          </button>
        </footer>
      </section>
    </div>
  );
}
