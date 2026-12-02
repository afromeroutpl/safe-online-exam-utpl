import { t } from "../../lib/i18n.js";
import { formatMessage } from "../../lib/i18n-format.js";
import { AlertCircle, ShieldCheck, X } from "lucide-react";
import { useState } from "react";
import { errorMessage, persistStudentReadinessPromptDismissal } from "../../lib/api.js";
import { BrandMark } from "../../components/brand-mark.js";
import { EmptyState } from "../../components/feedback.js";
import { SebLaunchButton } from "../seb/launch.js";
import { SebSetupCheckDialog } from "../seb/setup-check.js";
import { OnboardingContext, StudentQuizView } from "../../types.js";

export function StudentDashboard({ data }: { data: Record<string, any> }) {
  const quizzes: StudentQuizView[] = data.quizzes || [];
  const onboarding = (data.onboarding || {}) as OnboardingContext;
  const [showSetupCheck, setShowSetupCheck] = useState(false);
  const [showReadinessBanner, setShowReadinessBanner] = useState(onboarding.readinessRecommended !== false);
  const [dismissingReadinessBanner, setDismissingReadinessBanner] = useState(false);
  const [readinessBannerError, setReadinessBannerError] = useState("");

  const dismissReadinessBanner = async () => {
    if (dismissingReadinessBanner) return;
    setDismissingReadinessBanner(true);
    setReadinessBannerError("");
    try {
      await persistStudentReadinessPromptDismissal(data.configGrantToken);
      setShowReadinessBanner(false);
    } catch (error) {
      setReadinessBannerError(errorMessage(error, t("student.reminderDismissFailed")));
    } finally {
      setDismissingReadinessBanner(false);
    }
  };

  return (
    <main className="app-shell student-shell">
      <header className="topbar">
        <div className="topbar-title">
          <BrandMark />
          <div>
            <h1>Safe Online Exam</h1>
            <p>{data.courseName || formatMessage("admin.courseId", { id: data.courseId || "" })}</p>
          </div>
        </div>
        <div className="topbar-actions">
          <div className="stat-pill active">
            <span>{t("admin.availableTool")}</span>
            <strong>{quizzes.length}</strong>
          </div>
          <button className="button secondary" onClick={() => setShowSetupCheck(true)}>
            <ShieldCheck size={16} /> {t("seb.setupCheck")}
          </button>
        </div>
      </header>

      {showReadinessBanner && (
        <section className="onboarding-card student-onboarding-card" aria-labelledby="student-ready-title">
          <div>
            <span className="section-kicker">{t("student.beforeFirstQuiz")}</span>
            <h2 id="student-ready-title">{t("student.checkComputerTitle")}</h2>
            <p>{t("student.checkComputerHelp")}</p>
            {readinessBannerError && (
              <p className="field-error" role="alert">
                {readinessBannerError}
              </p>
            )}
          </div>
          <div className="student-onboarding-actions">
            <button className="button secondary" type="button" onClick={() => setShowSetupCheck(true)}>
              <ShieldCheck size={16} /> {t("student.runCheck")}
            </button>
            <button
              className="icon-button"
              type="button"
              onClick={() => void dismissReadinessBanner()}
              disabled={dismissingReadinessBanner}
              title={t("student.dismissCheckReminder")}
              aria-label={t("student.dismissCheckReminder")}
            >
              <X size={17} />
            </button>
          </div>
        </section>
      )}

      <section className="work-surface">
        <div className="list-header">
          <div>
            <h2>{t("student.quizzes")}</h2>
            <p>{t("student.openQuizzesHelp")}</p>
          </div>
        </div>
        {data.availabilityIncomplete === true && quizzes.length > 0 && (
          <div className="notice error" role="alert">
            <AlertCircle size={17} />
            <span>{t("student.availabilityIncomplete")}</span>
          </div>
        )}
        <div className="content-list">
          {quizzes.map((quiz) => (
            <article className="content-row student-row" key={quiz.id}>
              <div className="content-main">
                <span className="status-dot on" />
                <div>
                  <h3>{quiz.title}</h3>
                  <p>{quiz.quizTypeDisplay || t("student.canvasQuiz")}</p>
                </div>
              </div>
              <span className="status-pill enabled">{t("student.browserRequired")}</span>
              <SebLaunchButton
                grantUrl={quiz.configGrantUrl || quiz.configUrl}
                token={data.configGrantToken}
                label={t("student.launch")}
                browserReturnUrl={data.browserReturnUrl}
                handoffPurpose="student-list"
              />
            </article>
          ))}
          {quizzes.length === 0 && (
            <EmptyState
              title={data.availabilityIncomplete === true ? t("student.quizzesUnverified") : t("student.noQuizzes")}
              message={data.availabilityIncomplete === true ? t("student.reopenLater") : t("student.noQuizzesHelp")}
            />
          )}
        </div>
      </section>
      {showSetupCheck && (
        <SebSetupCheckDialog
          launchUrl={data.setupCheckLaunchUrl || data.setupCheckConfigUrl || "/seb/check/config.seb"}
          readinessUrl={data.sessionReadinessUrl || "/api/seb/session-readiness"}
          authToken={data.configGrantToken}
          browserReturnUrl={data.browserReturnUrl}
          onClose={() => setShowSetupCheck(false)}
          onCompleted={dismissReadinessBanner}
        />
      )}
    </main>
  );
}
