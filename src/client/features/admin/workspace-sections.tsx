import {
  BookOpen,
  Calculator,
  ChevronDown,
  Eye,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Trash2,
  Unlock
} from "lucide-react";
import clsx from "clsx";
import { t } from "../../lib/i18n.js";
import { formatMessage } from "../../lib/i18n-format.js";
import { SecretPanel } from "./secret-panel.js";
import type { AdminCourseView, AdminOverview, AdminToolPresetView, RevealedSecrets } from "../../types.js";

function adminReadinessLabel(status?: string): string {
  switch (status) {
    case "ready":
      return t("admin.readiness.ready");
    case "configured_unpublished":
      return t("admin.readiness.unpublished");
    case "not_yet_open":
      return t("admin.readiness.later");
    case "closed":
      return t("admin.readiness.closed");
    case "publication_conflict":
      return t("admin.readiness.conflict");
    case "publication_unknown":
    case "canvas_stale":
      return t("admin.readiness.refresh");
    case "canvas_missing":
      return t("admin.readiness.missing");
    case "settings_incomplete":
      return t("admin.readiness.incomplete");
    default:
      return t("admin.readiness.notReady");
  }
}

interface AdminCoursesSectionProps {
  overview: AdminOverview | null;
  loading: boolean;
  courses: AdminCourseView[];
  selectedCourseId: string;
  selectedCourse: AdminCourseView | null;
  query: string;
  includePast: boolean;
  revealed: Record<string, RevealedSecrets>;
  isBusy: (key: string) => boolean;
  onConnect: () => void;
  onQuery: (value: string) => void;
  onIncludePast: (value: boolean) => void;
  onOperationalTerm: (termId: string) => void;
  onSelectCourse: (courseId: string) => void;
  onLoadMore: () => void;
  onReveal: (key: string, url: string) => void;
  onRotateCourseQuitPassword: (course: AdminCourseView) => void;
  onMutate: (key: string, url: string, init: RequestInit, successMessage: string) => void;
  onResetCourse: (course: AdminCourseView) => void;
}

export function AdminCoursesSection({
  overview,
  loading,
  courses,
  selectedCourseId,
  selectedCourse,
  query,
  includePast,
  revealed,
  isBusy,
  onConnect,
  onQuery,
  onIncludePast,
  onOperationalTerm,
  onSelectCourse,
  onLoadMore,
  onReveal,
  onRotateCourseQuitPassword,
  onMutate,
  onResetCourse
}: AdminCoursesSectionProps) {
  return (
    <section
      className="work-surface admin-surface"
      id="admin-panel-courses"
      role="tabpanel"
      aria-labelledby="admin-tab-courses"
    >
      <aside className="admin-course-sidebar">
        <div className="admin-sidebar-heading">
          <div>
            <span className="section-kicker">Safe Online Exam</span>
            <h2>{t("admin.configuredCourses")}</h2>
          </div>
          <button className="button primary small" type="button" onClick={onConnect}>
            <Plus size={14} /> {t("common.connect")}
          </button>
        </div>
        <div className="search admin-search">
          <Search size={17} />
          <input
            value={query}
            onChange={(event) => onQuery(event.target.value)}
            placeholder={t("admin.searchCoursesFull")}
            aria-label={t("admin.searchConfigured")}
          />
        </div>
        <div className="admin-course-scope-controls">
          <label>
            {t("admin.operationalTerm")}
            <select
              value={overview?.operationalTerm?.id || ""}
              disabled={isBusy("operational-term") || !overview?.terms?.length}
              onChange={(event) => onOperationalTerm(event.target.value)}
            >
              {!overview?.terms?.length && <option value="">{t("admin.noActiveTerms")}</option>}
              {(overview?.terms || []).map((term) => (
                <option value={term.id} key={term.id}>
                  {term.name}
                </option>
              ))}
            </select>
          </label>
          <label className="checkbox-line compact">
            <input type="checkbox" checked={includePast} onChange={(event) => onIncludePast(event.target.checked)} />
            {t("admin.showPastCourses")}
          </label>
        </div>
        <div className="admin-course-list">
          {loading && !overview && (
            <div className="admin-loading">
              <RefreshCw className="spin" size={18} /> {t("admin.loadingCourses")}
            </div>
          )}
          {!loading && !courses.length && (
            <div className="empty-line">
              {query
                ? t("admin.noMatchingCourses")
                : includePast
                  ? t("admin.noConfiguredCourses")
                  : t("admin.noActiveConfiguredCourses")}
            </div>
          )}
          {courses.map((course) => (
            <button
              key={course.id}
              type="button"
              className={clsx("admin-course-row", selectedCourseId === course.id && "selected")}
              onClick={() => onSelectCourse(course.id)}
            >
              <span>
                <strong>{course.name}</strong>
                <small>{course.courseCode || formatMessage("admin.courseId", { id: course.id })}</small>
              </span>
              <span
                className={clsx("admin-count", course.enabledAssessmentCount > 0 && "active")}
                title={formatMessage("admin.assessmentCountTitle", {
                  enabled: course.enabledAssessmentCount,
                  total: course.assessmentCount
                })}
              >
                {course.enabledAssessmentCount}/{course.assessmentCount}
              </span>
            </button>
          ))}
          {!!overview?.nextCourseCursor && (
            <button
              className="button secondary admin-load-more"
              type="button"
              disabled={isBusy("courses:more")}
              onClick={onLoadMore}
            >
              <ChevronDown size={15} /> {isBusy("courses:more") ? t("admin.loadingMore") : t("admin.loadMoreCourses")}
            </button>
          )}
        </div>
      </aside>

      <div className="admin-course-detail">
        {selectedCourse ? (
          <>
            <div className="admin-detail-header">
              <div>
                <span className="section-kicker">{formatMessage("admin.courseId", { id: selectedCourse.id })}</span>
                <h2>{selectedCourse.name}</h2>
                <p>
                  {selectedCourse.courseCode || t("admin.noCourseCode")} ·{" "}
                  {adminCourseStateLabel(selectedCourse.workflowState)}
                </p>
              </div>
              <div className="admin-detail-actions">
                <button
                  className="button secondary compact"
                  type="button"
                  disabled={isBusy(`course:${selectedCourse.id}`)}
                  onClick={() =>
                    onReveal(
                      `course:${selectedCourse.id}`,
                      `/api/admin/courses/${encodeURIComponent(selectedCourse.id)}/passwords/reveal`
                    )
                  }
                >
                  <KeyRound size={15} /> {t("admin.coursePasswords")}
                </button>
                <button
                  className="button secondary compact"
                  type="button"
                  disabled={isBusy(`rotate-password:${selectedCourse.id}`)}
                  onClick={() => onRotateCourseQuitPassword(selectedCourse)}
                >
                  <RefreshCw size={15} /> {t("admin.rotateExit")}
                </button>
                <button
                  className="button primary compact"
                  type="button"
                  disabled={isBusy(`refresh:${selectedCourse.id}`)}
                  onClick={() =>
                    onMutate(
                      `refresh:${selectedCourse.id}`,
                      `/api/admin/courses/${encodeURIComponent(selectedCourse.id)}/refresh`,
                      { method: "POST" },
                      t("admin.courseRefreshed")
                    )
                  }
                >
                  <RefreshCw className={isBusy(`refresh:${selectedCourse.id}`) ? "spin" : ""} size={15} />{" "}
                  {t("admin.refreshCourse")}
                </button>
                <button
                  className="button danger compact"
                  type="button"
                  disabled={isBusy(`reset-course:${selectedCourse.id}`)}
                  onClick={() => onResetCourse(selectedCourse)}
                >
                  <Trash2 size={15} /> {t("admin.resetCourse")}
                </button>
              </div>
            </div>
            <SecretPanel secret={revealed[`course:${selectedCourse.id}`]} />
            {!!overview?.toolPresets?.length && (
              <section className="admin-course-presets">
                <div className="admin-course-presets-heading">
                  <div>
                    <strong>{t("admin.approvedToolsCourse")}</strong>
                    <small>{t("admin.assignedToolsDescription")}</small>
                  </div>
                  <span>
                    {formatMessage("admin.toolAssignmentCount", {
                      assigned: selectedCourse.adminToolPresetIds?.length || 0,
                      total: overview.toolPresets.length
                    })}
                  </span>
                </div>
                <div className="admin-course-preset-list">
                  {overview.toolPresets.map((preset) => {
                    const assigned = selectedCourse.adminToolPresetIds?.includes(preset.id) === true;
                    return (
                      <label className={clsx("admin-course-preset-option", assigned && "assigned")} key={preset.id}>
                        <input
                          type="checkbox"
                          checked={assigned}
                          disabled={isBusy(`assign-preset:${preset.id}`)}
                          onChange={(event) =>
                            onMutate(
                              `assign-preset:${preset.id}`,
                              `/api/admin/tool-presets/${encodeURIComponent(preset.id)}/courses/${encodeURIComponent(selectedCourse.id)}`,
                              { method: "PUT", body: JSON.stringify({ assigned: event.target.checked }) },
                              event.target.checked
                                ? formatMessage("admin.toolNowAvailable", { name: preset.name })
                                : formatMessage("admin.toolRemoved", { name: preset.name })
                            )
                          }
                        />
                        <span className="admin-course-preset-icon">
                          <Calculator size={16} />
                        </span>
                        <span className="admin-course-preset-copy">
                          <strong>{preset.name}</strong>
                          <small>{preset.tool.url}</small>
                        </span>
                        <span className={clsx("admin-assignment-state", assigned && "assigned")}>
                          {assigned ? t("admin.assigned") : t("admin.availableTool")}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </section>
            )}
            <div className="admin-assessment-heading">
              <div>
                <h3>{t("admin.assessments")}</h3>
              </div>
              <span>
                {formatMessage("admin.assessmentSummary", {
                  enabled: selectedCourse.enabledAssessmentCount,
                  total: selectedCourse.assessmentCount
                })}
              </span>
            </div>
            <div className="admin-assessment-list">
              {(selectedCourse.assessments || []).map((assessment) => {
                const route = `/api/admin/courses/${encodeURIComponent(selectedCourse.id)}/assessments/${encodeURIComponent(assessment.id)}`;
                const secretKey = `assessment:${assessment.id}`;
                return (
                  <article
                    className={clsx("admin-assessment-row", assessment.sebRequired && "enabled")}
                    key={assessment.id}
                  >
                    <div className="admin-assessment-main">
                      <span className="assessment-icon" aria-hidden="true">
                        <BookOpen size={16} />
                      </span>
                      <div>
                        <strong>{assessment.title}</strong>
                        <small>
                          {assessment.contentType === "NEW_QUIZ" ? t("admin.newQuiz") : t("admin.classicQuiz")} ·{" "}
                          {assessment.publicationStatus === "conflict"
                            ? t("admin.canvasStatusReview")
                            : assessment.publicationStatus === "unknown"
                              ? t("admin.canvasStatusUnavailable")
                              : assessment.published === true
                                ? t("admin.published")
                                : assessment.published === false
                                  ? t("admin.unpublished")
                                  : t("admin.canvasStatusUnavailable")}
                          {assessment.sebRequired ? ` · ${adminReadinessLabel(assessment.readinessStatus)}` : ""}
                        </small>
                      </div>
                    </div>
                    <div className="admin-assessment-actions">
                      <span className={clsx("status-pill", assessment.sebRequired ? "enabled" : "disabled")}>
                        {assessment.sebRequired ? <ShieldCheck size={13} /> : <Shield size={13} />}
                        {assessment.sebRequired ? t("admin.requiresSeb") : t("admin.browserNotRequired")}
                      </span>
                      {assessment.sebRequired ? (
                        <>
                          <button
                            className="button secondary compact"
                            type="button"
                            disabled={isBusy(secretKey)}
                            onClick={() => onReveal(secretKey, `${route}/passwords/reveal`)}
                          >
                            <Eye size={15} /> {t("admin.revealPasswords")}
                          </button>
                          <button
                            className="button secondary compact"
                            type="button"
                            disabled={isBusy(`reset:${assessment.id}`)}
                            onClick={() =>
                              onMutate(
                                `reset:${assessment.id}`,
                                `${route}/reset-defaults`,
                                { method: "POST" },
                                t("admin.assessmentReset")
                              )
                            }
                          >
                            <RefreshCw size={15} /> {t("admin.resetSettings")}
                          </button>
                          <button
                            className="button secondary compact"
                            type="button"
                            disabled={isBusy(`reset-password:${assessment.id}`)}
                            onClick={() =>
                              window.confirm(t("admin.confirm.resetExit")) &&
                              onMutate(
                                `reset-password:${assessment.id}`,
                                `${route}/quit-password/reset`,
                                { method: "POST" },
                                t("admin.assessmentExitReset")
                              )
                            }
                          >
                            <KeyRound size={15} /> {t("admin.resetExit")}
                          </button>
                          <button
                            className="button secondary compact"
                            type="button"
                            disabled={isBusy(`code:${assessment.id}`)}
                            onClick={() =>
                              onMutate(
                                `code:${assessment.id}`,
                                `${route}/regenerate-code`,
                                { method: "POST" },
                                t("admin.accessCodeRotated")
                              )
                            }
                          >
                            <KeyRound size={15} /> {t("admin.rotateAccessCode")}
                          </button>
                          <button
                            className="button danger compact"
                            type="button"
                            disabled={isBusy(`seb:${assessment.id}`)}
                            onClick={() =>
                              onMutate(
                                `seb:${assessment.id}`,
                                `${route}/seb`,
                                { method: "PUT", body: JSON.stringify({ required: false }) },
                                t("admin.assessmentDisabled")
                              )
                            }
                          >
                            <Unlock size={15} /> {t("common.disable")}
                          </button>
                        </>
                      ) : (
                        <button
                          className="button primary compact"
                          type="button"
                          disabled={isBusy(`seb:${assessment.id}`)}
                          onClick={() =>
                            onMutate(
                              `seb:${assessment.id}`,
                              `${route}/seb`,
                              { method: "PUT", body: JSON.stringify({ required: true }) },
                              t("admin.assessmentEnabled")
                            )
                          }
                        >
                          <Lock size={15} /> {t("admin.enableSeb")}
                        </button>
                      )}
                    </div>
                    {assessment.sebRequired && <SecretPanel secret={revealed[secretKey]} compact />}
                  </article>
                );
              })}
              {!selectedCourse.assessments?.length && (
                <div className="empty-state">
                  <BookOpen size={28} />
                  <strong>{t("admin.noSyncedAssessments")}</strong>
                  <span>{t("admin.refreshToDiscover")}</span>
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="empty-state">
            <BookOpen size={30} />
            <strong>{t("admin.selectCourse")}</strong>
            <span>{t("admin.selectCourseHelp")}</span>
          </div>
        )}
      </div>
    </section>
  );
}

interface AdminInstitutionSectionProps {
  presets: AdminToolPresetView[];
  isBusy: (key: string) => boolean;
  onCreate: () => void;
  onRollout: (preset: AdminToolPresetView) => void;
  onRetry: (presetId: string) => void;
  onEdit: (preset: AdminToolPresetView) => void;
  onDelete: (preset: AdminToolPresetView) => void;
}

export function AdminInstitutionSection({
  presets,
  isBusy,
  onCreate,
  onRollout,
  onRetry,
  onEdit,
  onDelete
}: AdminInstitutionSectionProps) {
  return (
    <section
      className="work-surface admin-settings-surface"
      id="admin-panel-institution"
      role="tabpanel"
      aria-labelledby="admin-tab-institution"
    >
      <div className="admin-page-heading">
        <div>
          <span className="section-kicker">{t("admin.institutionWide")}</span>
          <h2>{t("admin.approvedTools")}</h2>
          <p>{t("admin.approvedToolsHelp")}</p>
        </div>
        <button className="button primary compact" type="button" onClick={onCreate}>
          <Plus size={15} /> {t("admin.newExamTool")}
        </button>
      </div>
      <div className="admin-settings-section-heading">
        <div className="admin-settings-icon">
          <Calculator size={18} />
        </div>
        <div>
          <strong>{t("admin.toolLibrary")}</strong>
          <small>{t("admin.toolLibraryHelp")}</small>
        </div>
        <span>
          {formatMessage(presets.length === 1 ? "admin.toolCountOne" : "admin.toolCountMany", {
            count: presets.length
          })}
        </span>
      </div>
      <div className="admin-preset-grid">
        {presets.map((preset) => (
          <article className="admin-preset-card" key={preset.id}>
            <div className="admin-preset-card-header">
              <span className="admin-preset-icon">
                <Calculator size={18} />
              </span>
              <div>
                <strong>{preset.name}</strong>
                <small>{preset.description || t("admin.noDescription")}</small>
              </div>
            </div>
            <div className="admin-preset-url">
              <span>{t("admin.launchUrl")}</span>
              <code title={preset.tool.url}>{preset.tool.url}</code>
            </div>
            <footer className="admin-preset-card-footer">
              <div className="admin-preset-rollout-status">
                <span>
                  <BookOpen size={14} />
                  {formatMessage(
                    preset.assignedCourseCount === 1 ? "admin.assignedCourseOne" : "admin.assignedCourseMany",
                    { count: preset.assignedCourseCount }
                  )}
                </span>
                {!!preset.pendingAssignmentCount && (
                  <small>{formatMessage("admin.pendingAssignments", { count: preset.pendingAssignmentCount })}</small>
                )}
                {!!preset.failedAssignmentCount && (
                  <small className="error">
                    {formatMessage("admin.failedAssignments", { count: preset.failedAssignmentCount })}
                  </small>
                )}
              </div>
              <div className="admin-preset-actions">
                <button className="button primary compact" type="button" onClick={() => onRollout(preset)}>
                  <BookOpen size={15} /> {t("admin.assignCourses")}
                </button>
                {!!preset.failedAssignmentCount && (
                  <button
                    className="button secondary compact"
                    type="button"
                    disabled={isBusy(`retry-preset:${preset.id}`)}
                    onClick={() => onRetry(preset.id)}
                  >
                    <RefreshCw size={15} /> {t("common.retry")}
                  </button>
                )}
                <button className="button secondary compact" type="button" onClick={() => onEdit(preset)}>
                  <Settings size={15} /> {t("common.edit")}
                </button>
                <button
                  className="button secondary danger compact"
                  type="button"
                  disabled={isBusy(`delete-preset:${preset.id}`)}
                  onClick={() => onDelete(preset)}
                >
                  <Trash2 size={15} /> {t("common.delete")}
                </button>
              </div>
            </footer>
          </article>
        ))}
        {!presets.length && (
          <div className="empty-state admin-settings-empty">
            <Calculator size={30} />
            <strong>{t("admin.noApprovedTools")}</strong>
            <span>{t("admin.noApprovedToolsHelp")}</span>
            <button className="button primary compact" type="button" onClick={onCreate}>
              <Plus size={15} /> {t("admin.createFirstTool")}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

function adminCourseStateLabel(state?: string | null): string {
  switch (state) {
    case "available":
      return t("admin.courseActive");
    case "completed":
      return t("admin.courseCompleted");
    case "created":
    case "unpublished":
      return t("admin.unpublished");
    case "deleted":
      return t("admin.courseDeleted");
    default:
      return t("admin.canvasStatusUnavailable");
  }
}
