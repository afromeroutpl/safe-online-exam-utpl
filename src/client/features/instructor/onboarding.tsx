import { formatMessage } from "../../lib/i18n-format.js";
import { t } from "../../lib/i18n.js";
import { AlertCircle, ArrowLeft, Calculator, Check, Lock, Shield, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import type { CourseSebDefaults } from "../../../shared/models.js";
import { errorMessage } from "../../lib/api.js";
import { useDialogInitialFocus, useEscapeToClose } from "../../hooks/dialog.js";
import { externalToolsValidationMessage } from "../exam-tools/index.js";
import { DefaultsEditor, useDefaultsDraft } from "./defaults.js";
import { coursePasswordValidationMessage } from "./settings-dialog.js";
import { InstructorSetupStep } from "../../types.js";

export function InstructorSetupWizard({
  courseName,
  defaults,
  securityReady,
  enabledAssessmentCount,
  required,
  onClose,
  onComplete
}: {
  courseName: string;
  defaults: CourseSebDefaults;
  securityReady: boolean;
  enabledAssessmentCount: number;
  required: boolean;
  onClose: () => void;
  onComplete: (defaults: CourseSebDefaults) => Promise<void>;
}) {
  useEscapeToClose(required ? undefined : onClose);
  const dialogRef = useRef<HTMLElement>(null);
  useDialogInitialFocus(dialogRef);
  const [step, setStep] = useState<InstructorSetupStep>("welcome");
  const [draft, setDraft] = useDefaultsDraft(defaults);
  const [startPasswordEnabled, setStartPasswordEnabled] = useState(
    () => !!draft.startPassword || draft.hasStartPassword === true
  );
  const [finishing, setFinishing] = useState(false);
  const [error, setError] = useState("");
  const [showPasswordValidationErrors, setShowPasswordValidationErrors] = useState(false);
  const [showToolValidationErrors, setShowToolValidationErrors] = useState(false);
  const steps: Array<{ id: InstructorSetupStep; label: string }> = [
    { id: "welcome", label: t("instructor.welcome") },
    { id: "security", label: t("seb.exitPassword") },
    { id: "tools", label: t("instructor.examTools") },
    { id: "enable", label: t("instructor.firstAssessment") }
  ];
  const stepIndex = steps.findIndex((candidate) => candidate.id === step);
  const previousStep = stepIndex > 0 ? steps[stepIndex - 1].id : null;
  const nextStep = stepIndex < steps.length - 1 ? steps[stepIndex + 1].id : null;
  const hasExistingExitSecurity = securityReady;

  useEffect(() => {
    setError("");
  }, [draft, startPasswordEnabled]);

  const validateStep = (candidate: InstructorSetupStep): boolean => {
    if (candidate === "security") {
      const passwordError = coursePasswordValidationMessage(draft, startPasswordEnabled, !hasExistingExitSecurity);
      setShowPasswordValidationErrors(!!passwordError);
      if (passwordError) {
        setError(t("instructor.reviewTheHighlightedPasswordRequirementsBeforeContinuing"));
        return false;
      }
    }
    if (candidate === "tools") {
      const toolError = externalToolsValidationMessage(draft.externalTools);
      setShowToolValidationErrors(!!toolError);
      if (toolError) {
        setError(formatMessage("instructor.reviewTheExamToolSettingsBeforeContinuing", { error: toolError }));
        return false;
      }
    }
    return true;
  };

  const advance = () => {
    if (!nextStep || !validateStep(step)) return;
    setError("");
    setStep(nextStep);
  };

  const finish = async () => {
    const passwordError = coursePasswordValidationMessage(draft, startPasswordEnabled, !hasExistingExitSecurity);
    const toolError = externalToolsValidationMessage(draft.externalTools);
    if (passwordError || toolError) {
      setShowPasswordValidationErrors(!!passwordError);
      setShowToolValidationErrors(!!toolError);
      setStep(passwordError ? "security" : toolError ? "tools" : "security");
      setError(
        passwordError
          ? t("instructor.reviewTheHighlightedPasswordRequirementsBeforeFinishing")
          : formatMessage("instructor.reviewTheExamToolSettingsError", { error: toolError || "" })
      );
      return;
    }
    setFinishing(true);
    setError("");
    try {
      await onComplete(draft);
    } catch (completeError) {
      setError(errorMessage(completeError, t("instructor.courseSetupCouldNotBeCompleted")));
    } finally {
      setFinishing(false);
    }
  };

  const content = {
    welcome: {
      title: t("instructor.letsGetYourCourseReady"),
      description: t("instructor.youWillSetOneRequiredExitPassword")
    },
    security: {
      title: t("instructor.setYourCourseExitPassword"),
      description: t("instructor.studentsNeedThisPasswordToLeaveA")
    },
    tools: {
      title: t("instructor.chooseCourseExamTools"),
      description: t("instructor.addTheApprovedToolsStudentsNeedDuring")
    },
    enable: {
      title: t("instructor.enableTheFirstAssessment"),
      description:
        enabledAssessmentCount > 0
          ? enabledAssessmentCount === 1
            ? formatMessage("instructor.countAssessmentIsAlreadyEnabledFinishThis", { count: enabledAssessmentCount })
            : formatMessage("instructor.countAssessmentsAreAlreadyEnabledFinishThis", { count: enabledAssessmentCount })
          : t("instructor.finishThisGuideThenChooseAnAssessment")
    }
  }[step];

  return (
    <div className="dialog-backdrop" role="presentation">
      <section
        ref={dialogRef}
        className="dialog instructor-setup-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="setup-wizard-title"
        tabIndex={-1}
      >
        <header className="dialog-header">
          <div>
            <span className="section-kicker">{t("instructor.guidedCourseSetup")}</span>
            <h2 id="setup-wizard-title">{t("instructor.setUpSafeOnlineExam")}</h2>
          </div>
          {!required && (
            <button
              className="icon-button"
              type="button"
              onClick={onClose}
              title={t("instructor.closeSetup")}
              aria-label={t("instructor.closeSetup")}
            >
              <X size={17} />
            </button>
          )}
        </header>
        <p className="setup-wizard-course">
          {required
            ? formatMessage("instructor.nameIsConnectedToCanvasCompleteThe", { name: courseName })
            : formatMessage("instructor.nameIsConnectedToCanvasReviewThese", { name: courseName })}
        </p>
        <ol className="setup-wizard-progress" aria-label={t("instructor.courseSetupProgress")}>
          {steps.map((candidate, index) => (
            <li className={clsx(index === stepIndex && "active", index < stepIndex && "complete")} key={candidate.id}>
              <button
                type="button"
                disabled={index > stepIndex}
                onClick={() => {
                  setError("");
                  setStep(candidate.id);
                }}
              >
                <span>{index < stepIndex ? <Check size={14} /> : index + 1}</span>
                {candidate.label}
              </button>
            </li>
          ))}
        </ol>
        <section className="setup-wizard-body" aria-live="polite">
          <span className="section-kicker">
            {formatMessage("instructor.stepStepOfTotal", { step: stepIndex + 1, total: steps.length })}
          </span>
          <h3>{content.title}</h3>
          <p>{content.description}</p>
          {step === "welcome" && (
            <div className="setup-wizard-welcome" aria-label={t("instructor.whatYouWillSetUp")}>
              <div>
                <Shield size={18} />
                <span>
                  <strong>{t("seb.exitPassword")}</strong>
                  <small>{t("instructor.requiredBeforeAnAssessmentCanBeEnabled")}</small>
                </span>
              </div>
              <div>
                <Calculator size={18} />
                <span>
                  <strong>{t("instructor.examTools")}</strong>
                  <small>{t("instructor.optionalToolsStudentsCanUseDuringThe")}</small>
                </span>
              </div>
            </div>
          )}
          {(step === "security" || step === "tools") && (
            <div className="setup-wizard-editor">
              <DefaultsEditor
                draft={draft}
                setDraft={setDraft}
                startPasswordEnabled={startPasswordEnabled}
                setStartPasswordEnabled={setStartPasswordEnabled}
                visibleSection={step === "security" ? "password" : "tools"}
                requireExitPassword={step === "security" && !hasExistingExitSecurity}
                showPasswordValidationErrors={showPasswordValidationErrors}
                showToolValidationErrors={showToolValidationErrors}
              />
            </div>
          )}
          <p className="setup-wizard-reassurance">{t("instructor.youCanAlwaysChangeTheseLaterIn")}</p>
        </section>
        <footer className="dialog-actions setup-wizard-actions">
          {!required && (
            <button className="button secondary" type="button" onClick={onClose}>
              {t("instructor.finishLater")}
            </button>
          )}
          {previousStep && (
            <button
              className="button secondary"
              type="button"
              onClick={() => {
                setError("");
                setStep(previousStep);
              }}
            >
              <ArrowLeft size={16} /> {t("instructor.back")}
            </button>
          )}
          {step === "enable" ? (
            <button className="button primary" type="button" disabled={finishing} onClick={() => void finish()}>
              <Check size={16} /> {finishing ? t("admin.saving") : t("instructor.saveAndFinish")}
            </button>
          ) : nextStep ? (
            <button className="button primary" type="button" onClick={advance}>
              {step === "security" ? <Lock size={16} /> : <Check size={16} />} {t("instructor.continue")}
            </button>
          ) : null}
        </footer>
        {error && (
          <div className="notice error setup-validation-error" role="alert">
            <AlertCircle size={17} /> <span>{error}</span>
          </div>
        )}
      </section>
    </div>
  );
}
