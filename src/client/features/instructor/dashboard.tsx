import { ExamManagementPanel } from "../exam-management/panel.js";
import { formatMessage } from "../../lib/i18n-format.js";
import { getLocale, t } from "../../lib/i18n.js";
import { BookOpen, ExternalLink, Lock, RefreshCw, Search, Settings, Shield, ShieldCheck, Unlock } from "lucide-react";
import { lazy, Suspense, useMemo, useState } from "react";
import clsx from "clsx";
import type { CourseSebDefaults } from "../../../shared/models.js";
import { canEnableSebAssessment } from "../../../shared/models.js";
import {
  actionHeaders,
  apiErrorDetail,
  apiMessage,
  clientRequestError,
  errorMessage,
  onboardingRecovery,
  redirectForAuth,
  requestJson
} from "../../lib/api.js";
import { BrandMark } from "../../components/brand-mark.js";
import { EmptyState, RecoveryNotice, ToastRegion } from "../../components/feedback.js";
import { clientId } from "../../lib/id.js";
import { normalizeCourseDefaults } from "../../lib/settings.js";
import { OnboardingContext, OnboardingRecovery, QuizView, Toast } from "../../types.js";

const DefaultsDialog = lazy(async () => ({
  default: (await import("./defaults.js")).DefaultsDialog
}));
const InstructorSetupWizard = lazy(async () => ({
  default: (await import("./onboarding.js")).InstructorSetupWizard
}));
const SettingsDialog = lazy(async () => ({
  default: (await import("./settings-dialog.js")).SettingsDialog
}));

export function TeacherDashboard({ data }: { data: Record<string, any> }) {
  const [items, setItems] = useState<QuizView[]>(data.quizzes || []);
  const [settings, setSettings] = useState<Record<string, any>>(data.quizSebSettings || {});
  const [courseDefaults, setCourseDefaults] = useState<CourseSebDefaults>(() =>
    normalizeCourseDefaults(data.courseDefaults, data.courseId)
  );
  const [query, setQuery] = useState("");
  const [activeItem, setActiveItem] = useState<QuizView | null>(null);
  const [showDefaults, setShowDefaults] = useState(false);
  const [defaultsInitialSection, setDefaultsInitialSection] = useState<"password" | "urls" | "tools">("password");
  const [showSetupWizard, setShowSetupWizard] = useState(data.showSetupWizard === true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [recovery, setRecovery] = useState<OnboardingRecovery | null>(null);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return items;
    return items.filter((item) => `${item.title} ${item.quizTypeDisplay || ""}`.toLowerCase().includes(normalized));
  }, [items, query]);

  const configuredCount = useMemo(
    () => items.filter((item) => settings[item.id]?.sebRequired).length,
    [items, settings]
  );
  const readyCount = useMemo(
    () => items.filter((item) => settings[item.id]?.sebRequired && item.readiness?.status === "ready").length,
    [items, settings]
  );
  const needsExitPassword = useMemo(
    () =>
      items.some(
        (item) => !settings[item.id]?.sebRequired && !canEnableSebAssessment(settings[item.id], courseDefaults)
      ),
    [courseDefaults, items, settings]
  );
  const onboarding = (data.onboarding || {}) as OnboardingContext;
  const courseSecurityReady =
    onboarding.courseSecurityReady === true || canEnableSebAssessment(undefined, courseDefaults);

  const openCourseSettings = (section: "password" | "urls" | "tools" = "password") => {
    setDefaultsInitialSection(section);
    setShowDefaults(true);
  };
  const handleRecovery = (value: unknown) => {
    const next = onboardingRecovery(value, "instructor");
    if (next) {
      setRecovery(next);
      pushToast("error", next.message);
    }
  };

  const pushToast = (tone: Toast["tone"], message: string) => {
    const id = clientId("toast");
    setToasts((current) => [...current, { id, tone, message }]);
    window.setTimeout(() => {
      setToasts((current) => current.filter((toast) => toast.id !== id));
    }, 5200);
  };

  async function toggleSeb(item: QuizView) {
    const enabled = !!settings[item.id]?.sebRequired;
    if (!enabled && !canEnableSebAssessment(settings[item.id], courseDefaults)) {
      openCourseSettings("password");
      pushToast("error", t("instructor.setAnExitPasswordInSettingsBefore"));
      return;
    }
    setBusyId(item.id);
    try {
      const body = await requestJson(
        `/api/quizzes/${encodeURIComponent(data.courseId)}/${encodeURIComponent(item.id)}/seb/${enabled ? "disable" : "enable"}`,
        { method: "POST", headers: actionHeaders(data.authToken) }
      );
      if (redirectForAuth(body)) return;
      if (!body.success) {
        handleRecovery(body);
        pushToast("error", apiMessage(body, t("instructor.theSafeOnlineExamSettingCouldNot")));
      } else {
        setSettings((current) => ({
          ...current,
          [item.id]: body.setting || { ...current[item.id], sebRequired: !enabled }
        }));
        if (body.readiness) {
          setItems((current) =>
            current.map((candidate) =>
              candidate.id === item.id ? applyReadiness(candidate, body.readiness as QuizView["readiness"]) : candidate
            )
          );
        }
        pushToast(
          "success",
          enabled
            ? t("instructor.safeOnlineExamDisabled")
            : apiMessage(
                body,
                item.published === true
                  ? t("instructor.safeOnlineExamEnabled")
                  : t("instructor.safeOnlineExamConfiguredPublishAndCheck")
              )
        );
      }
    } catch (error) {
      handleRecovery(error);
      pushToast("error", errorMessage(error, t("instructor.theSafeOnlineExamSettingCouldNot")));
    } finally {
      setBusyId(null);
    }
  }

  async function refresh() {
    setBusyId("refresh");
    try {
      const body = await requestJson(`/api/quizzes/course/${encodeURIComponent(data.courseId)}/refresh`, {
        method: "POST",
        headers: actionHeaders(data.authToken)
      });
      if (redirectForAuth(body)) return;
      if (body.success) {
        const readinessById = new Map<string, QuizView["readiness"]>(
          (Array.isArray(body.readiness) ? body.readiness : []).map((value: any) => [String(value.id), value])
        );
        setItems((current) =>
          Array.isArray(body.assessments)
            ? (body.assessments as QuizView[])
            : current.map((item) => {
                const readiness = readinessById.get(item.id);
                return readiness ? applyReadiness(item, readiness) : item;
              })
        );
        const blockedReadiness = (Array.isArray(body.readiness) ? body.readiness : []).filter(
          (value: any) => settings[String(value.id)]?.sebRequired && value.status !== "ready"
        );
        const onlyScheduled =
          blockedReadiness.length > 0 && blockedReadiness.every((value: any) => value.status === "not_yet_open");
        pushToast(
          body.blockedCount > 0 && !onlyScheduled ? "error" : "success",
          onlyScheduled
            ? formatMessage("instructor.readyReadyBlockedConfiguredAndWaitingFor", {
                ready: body.readyCount || 0,
                blocked: body.blockedCount || 0
              })
            : formatMessage("instructor.readyReadyBlockedConfiguredButNotReady", {
                ready: body.readyCount || 0,
                blocked: body.blockedCount || 0
              })
        );
      } else {
        handleRecovery(body);
        pushToast("error", apiMessage(body, t("instructor.couldNotRefreshCanvasContent")));
      }
    } catch (error) {
      handleRecovery(error);
      pushToast("error", errorMessage(error, t("instructor.couldNotRefreshCanvasContent")));
    } finally {
      setBusyId(null);
    }
  }

  async function saveCourseDefaults(next: CourseSebDefaults, successMessage = t("instructor.courseDefaultsSaved")) {
    const body = await requestJson(`/api/quizzes/course/${encodeURIComponent(data.courseId)}/defaults`, {
      method: "PUT",
      headers: { "content-type": "application/json", ...actionHeaders(data.authToken) },
      body: JSON.stringify(next)
    });
    if (redirectForAuth(body)) return;
    if (!body.success) {
      handleRecovery(body);
      throw clientRequestError(
        typeof body.error_code === "string" ? body.error_code : undefined,
        undefined,
        apiErrorDetail(body.message)
      );
    }
    setCourseDefaults(normalizeCourseDefaults(body.defaults, data.courseId));
    if (successMessage) {
      pushToast("success", successMessage);
    }
  }

  async function completeSetupWizard(next: CourseSebDefaults) {
    await saveCourseDefaults({ ...next, setupCompleted: true }, "");
    setShowSetupWizard(false);
    pushToast("success", t("instructor.courseSetupCompleteYouCanNowEnable"));
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="topbar-title">
          <BrandMark />
          <div>
            <h1>Safe Online Exam</h1>
            <p>{data.courseName || formatMessage("admin.courseId", { id: data.courseId })}</p>
          </div>
        </div>
        <div className="topbar-actions">
          <div className="stat-pill">
            <span>{t("instructor.total")}</span>
            <strong>{items.length}</strong>
          </div>
          <div className="stat-pill active">
            <span>{t("admin.readiness.ready")}</span>
            <strong>{readyCount}</strong>
          </div>
          <div className="stat-pill">
            <span>{t("instructor.configured")}</span>
            <strong>{configuredCount}</strong>
          </div>
          <button
            className="icon-button"
            onClick={refresh}
            disabled={busyId === "refresh"}
            title={t("instructor.refreshCanvasContent")}
          >
            <RefreshCw size={18} />
          </button>
          <button
            className="button secondary header-settings-button"
            type="button"
            onClick={() => openCourseSettings()}
          >
            <Settings size={16} /> {t("instructor.settings")}
          </button>
        </div>
      </header>

      {data.examManagementEnabled === true && (
        <ExamManagementPanel courseId={data.courseId} assessments={items} authToken={data.authToken} />
      )}

      <Suspense fallback={<InstructorDialogLoadingFallback />}>
        {showSetupWizard && (
          <InstructorSetupWizard
            courseName={data.courseName || formatMessage("admin.courseId", { id: data.courseId })}
            defaults={courseDefaults}
            securityReady={courseSecurityReady}
            enabledAssessmentCount={onboarding.enabledAssessmentCount || configuredCount}
            required={onboarding.courseSetupComplete !== true && courseDefaults.setupCompleted !== true}
            onClose={() => setShowSetupWizard(false)}
            onComplete={completeSetupWizard}
          />
        )}
      </Suspense>

      {recovery && <RecoveryNotice recovery={recovery} onDismiss={() => setRecovery(null)} />}

      <section className="work-surface assessment-surface">
        <div className="list-header">
          <div>
            <h2>{t("admin.assessments")}</h2>
          </div>
          <div className="search">
            <Search size={18} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("instructor.searchQuizzes")}
            />
          </div>
        </div>
        {needsExitPassword && (
          <div className="notice error">
            <Lock size={17} /> {t("instructor.setAnExitPasswordInCourseDefaults")}
          </div>
        )}
        <div className="content-list">
          {filtered.map((item) => {
            const setting = settings[item.id] || {};
            const enabled = !!setting.sebRequired;
            const canEnable = enabled || canEnableSebAssessment(setting, courseDefaults);
            const ready = enabled && item.readiness?.status === "ready";
            const availabilityWindow = enabled ? availabilityWindowLabel(item.unlockAt, item.lockAt) : null;
            return (
              <article className="content-row teacher-row" key={item.id}>
                <div className="content-main">
                  <span className="assessment-icon" aria-hidden="true">
                    <BookOpen size={18} />
                  </span>
                  <div>
                    <h3>{item.title}</h3>
                    <p>
                      {item.quizTypeDisplay || item.contentType || t("instructor.canvasContent")}
                      <span className={clsx("assessment-status", ready && "enabled")}>
                        {ready ? <ShieldCheck size={13} /> : <Shield size={13} />}
                        {enabled ? readinessMessage(item.readiness?.status) : t("admin.browserNotRequired")}
                      </span>
                      {enabled && (
                        <span className="assessment-status">
                          Canvas:{" "}
                          {publicationLabel(
                            item.readiness?.publicationStatus || item.publication?.status,
                            item.published
                          )}
                        </span>
                      )}
                    </p>
                    {availabilityWindow && <p className="muted">{availabilityWindow}</p>}
                  </div>
                </div>
                <div className="row-actions">
                  {item.htmlUrl && (
                    <a
                      className="icon-button"
                      href={item.htmlUrl}
                      target="_blank"
                      rel="noreferrer"
                      title={t("instructor.openInCanvas")}
                    >
                      <ExternalLink size={17} />
                    </a>
                  )}
                  {enabled && (
                    <button
                      className="icon-button"
                      onClick={() => setActiveItem(item)}
                      title={t("instructor.quizSettings")}
                    >
                      <Settings size={17} />
                    </button>
                  )}
                  <button
                    className={clsx("button", enabled ? "danger" : "primary")}
                    onClick={() => toggleSeb(item)}
                    disabled={busyId === item.id || !canEnable}
                    title={
                      canEnable
                        ? enabled
                          ? t("instructor.disableSafeOnlineExam")
                          : t("admin.enableSeb")
                        : t("instructor.setAnExitPasswordInCourseDefaults2")
                    }
                  >
                    {enabled ? <Unlock size={16} /> : <Lock size={16} />}
                    {enabled ? t("common.disable") : t("common.enable")}
                  </button>
                </div>
              </article>
            );
          })}
          {filtered.length === 0 && (
            <EmptyState
              title={items.length === 0 ? t("instructor.noQuizzesInThisCourse") : t("instructor.noQuizzesFound")}
              message={items.length === 0 ? undefined : t("instructor.tryADifferentSearch")}
            />
          )}
        </div>
      </section>

      <Suspense fallback={<InstructorDialogLoadingFallback />}>
        {activeItem && (
          <SettingsDialog
            item={activeItem}
            nativeApplicationPilot={data.nativeApplicationPilot === true}
            courseId={data.courseId}
            userId={data.userId}
            authToken={data.authToken}
            setting={settings[activeItem.id] || {}}
            courseDefaults={courseDefaults}
            onClose={() => setActiveItem(null)}
            onSaved={(saved) => {
              setSettings((current) => ({ ...current, [activeItem.id]: saved.setting || saved }));
              setActiveItem(null);
              pushToast("success", t("instructor.quizSettingsSaved"));
            }}
            onReset={(saved) => {
              setSettings((current) => ({ ...current, [activeItem.id]: saved.setting || saved }));
              pushToast("success", t("instructor.quizResetToCourseDefaults"));
            }}
          />
        )}

        {showDefaults && (
          <DefaultsDialog
            defaults={courseDefaults}
            courseId={data.courseId}
            authToken={data.authToken}
            nativeApplicationPilot={data.nativeApplicationPilot === true}
            initialSection={defaultsInitialSection}
            onClose={() => setShowDefaults(false)}
            onSave={async (next) => {
              await saveCourseDefaults({ ...next, setupCompleted: courseDefaults.setupCompleted === true });
              setShowDefaults(false);
            }}
          />
        )}
      </Suspense>

      <ToastRegion toasts={toasts} onDismiss={(id) => setToasts((current) => current.filter((t) => t.id !== id))} />
    </main>
  );
}

function publicationLabel(status?: string, published?: boolean | null): string {
  if (status === "published") return t("admin.published");
  if (status === "unpublished") return t("admin.unpublished");
  if (status === "conflict") return t("instructor.needsReview");
  if (status === "unknown") return t("instructor.needsRefresh");
  if (published === true) return t("admin.published");
  if (published === false) return t("admin.unpublished");
  return t("instructor.needsRefresh");
}

function applyReadiness(item: QuizView, readiness: QuizView["readiness"]): QuizView {
  if (!readiness) return item;
  return {
    ...item,
    readiness,
    published:
      readiness.publicationStatus === "published" ? true : readiness.publicationStatus === "unpublished" ? false : null,
    publication: {
      ...item.publication,
      status: readiness.publicationStatus,
      confidence: readiness.publicationConfidence,
      checkedAt: readiness.verifiedAt || undefined
    },
    unlockAt: readiness.unlockAt,
    lockAt: readiness.lockAt
  };
}

function formatCanvasTime(value?: string | null): string | null {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) ? parsed.toLocaleString(getLocale() === "es" ? "es-EC" : undefined) : null;
}

function availabilityWindowLabel(unlockAt?: string | null, lockAt?: string | null): string | null {
  const opens = formatCanvasTime(unlockAt);
  const closes = formatCanvasTime(lockAt);
  const parts = [
    opens ? formatMessage("instructor.opensDate", { date: opens }) : null,
    closes ? formatMessage("instructor.closesDate", { date: closes }) : null
  ].filter((value): value is string => !!value);
  return parts.length > 0 ? parts.join(" · ") : null;
}

function readinessMessage(status?: string): string {
  switch (status) {
    case "ready":
      return t("admin.readiness.ready");
    case "configured_unpublished":
      return t("instructor.configuredPublishInCanvas");
    case "not_yet_open":
      return t("instructor.configuredNotOpenYet");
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

function InstructorDialogLoadingFallback() {
  return (
    <div className="dialog-backdrop" role="presentation">
      <section className="dialog" role="status" aria-label={t("instructor.loadingAssessmentSettings")}>
        <RefreshCw className="spin" size={18} /> {t("instructor.loadingAssessmentSettings2")}
      </section>
    </div>
  );
}
