import { NativeApplicationSelectionPanel } from "./native-application-selection.js";
import { formatMessage } from "../../lib/i18n-format.js";
import { getLocale, t } from "../../lib/i18n.js";
import { AlertCircle, Check, Eye, EyeOff, Save, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import type { CourseSebDefaults, ExternalToolConfig, SebUrlRule } from "../../../shared/models.js";
import { canEnableSebAssessment, normalizeCourseExternalTools, normalizeUrlRules } from "../../../shared/models.js";
import {
  evaluateSebPasswordRequirements,
  normalizeSebPassword,
  SEB_PASSWORD_MAX_LENGTH,
  SEB_PASSWORD_MIN_LENGTH,
  sebPasswordPolicyMessage,
  sebPasswordPolicyViolation
} from "../../../shared/seb-password-policy.js";
import type { SebPasswordPurpose } from "../../../shared/seb-password-policy.js";
import { actionHeaders, apiMessage, errorMessage, redirectForAuth, requestJson } from "../../lib/api.js";
import { useDialogInitialFocus, useEscapeToClose } from "../../hooks/dialog.js";
import { externalToolsValidationMessage, urlRulesValidationMessage } from "../exam-tools/index.js";
import { SettingsSections } from "./settings-sections.js";
import { rulesForSetting } from "../../lib/settings.js";
import { QuizView, RevealedPasswordValue } from "../../types.js";

export function SettingsDialog({
  item,
  nativeApplicationPilot = false,
  courseId,
  userId,
  authToken,
  setting,
  courseDefaults,
  onClose,
  onSaved,
  onReset
}: {
  item: QuizView;
  nativeApplicationPilot?: boolean;
  courseId: string;
  userId: string;
  authToken?: string;
  setting: Record<string, any>;
  courseDefaults: CourseSebDefaults;
  onClose: () => void;
  onSaved: (body: any) => void;
  onReset: (body: any) => void;
}) {
  useEscapeToClose(onClose);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  useDialogInitialFocus(closeButtonRef);
  const [usesDefaults, setUsesDefaults] = useState(setting.usesCourseDefaults !== false);
  const [urlRules, setUrlRules] = useState<SebUrlRule[]>(() => rulesForSetting(setting, courseDefaults));
  const [externalToolIds, setExternalToolIds] = useState<string[] | null>(() =>
    Array.isArray(setting.externalToolIds)
      ? setting.externalToolIds.filter((id: unknown) => typeof id === "string")
      : null
  );
  const [quizOnlyTools, setQuizOnlyTools] = useState<ExternalToolConfig[]>(() =>
    normalizeCourseExternalTools(setting.quizOnlyExternalTools).map((tool) => ({ ...tool, enabled: true }))
  );
  const [passwordOverride, setPasswordOverride] = useState(setting.quitPasswordOverride === true);
  const [quitPassword, setQuitPassword] = useState("");
  const [startPasswordOverride, setStartPasswordOverride] = useState(setting.startPasswordOverride === true);
  const [startPassword, setStartPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPasswordValidationErrors, setShowPasswordValidationErrors] = useState(false);
  const [showUrlValidationErrors, setShowUrlValidationErrors] = useState(false);
  const [showToolValidationErrors, setShowToolValidationErrors] = useState(false);

  useEffect(() => {
    setError(null);
  }, [externalToolIds, passwordOverride, quitPassword, quizOnlyTools, startPassword, startPasswordOverride, urlRules]);

  const customizeUrlRules = (next: SebUrlRule[]) => {
    setUsesDefaults(false);
    setUrlRules(next);
  };
  const customizeExternalToolIds = (next: string[] | null) => setExternalToolIds(next);
  const customizePasswordOverride = (next: boolean) => {
    setUsesDefaults(false);
    setPasswordOverride(next);
  };
  const customizeQuitPassword = (next: string) => {
    setUsesDefaults(false);
    setQuitPassword(next);
  };
  const customizeStartPasswordOverride = (next: boolean) => {
    setUsesDefaults(false);
    setStartPasswordOverride(next);
  };
  const customizeStartPassword = (next: string) => {
    setUsesDefaults(false);
    setStartPassword(next);
  };

  async function save() {
    setSaving(true);
    setError(null);
    const startPasswordError = startPasswordOverride
      ? passwordValidationMessage(startPassword, "start", {
          required: !(setting.startPasswordOverride === true && setting.hasStartPassword === true),
          otherPassword: passwordOverride ? quitPassword : null
        })
      : null;
    const exitPasswordError = passwordOverride
      ? passwordValidationMessage(quitPassword, "exit", {
          required: !(setting.quitPasswordOverride === true && setting.hasQuitPassword === true),
          otherPassword: startPasswordOverride ? startPassword : null
        })
      : null;
    if (startPasswordError || exitPasswordError) {
      setShowPasswordValidationErrors(true);
      setError(t("instructor.reviewTheHighlightedQuizPasswordRequirementsBefore"));
      setSaving(false);
      return;
    }
    const urlError = urlRulesValidationMessage(urlRules);
    if (urlError) {
      setShowUrlValidationErrors(true);
      setError(formatMessage("instructor.reviewTheWebsiteAccessSettingsBeforeSaving", { error: urlError }));
      setSaving(false);
      return;
    }
    const toolError = externalToolsValidationMessage(quizOnlyTools);
    if (toolError) {
      setShowToolValidationErrors(true);
      setError(formatMessage("admin.fixTool", { error: toolError }));
      setSaving(false);
      return;
    }
    try {
      const body = {
        quizId: item.id,
        contentId: item.id.startsWith("newquiz:") ? item.id : undefined,
        courseId,
        ssoDomains: [],
        educationalToolDomains: [],
        urlRules,
        externalToolIds,
        quizOnlyExternalTools: quizOnlyTools,
        quitPassword: passwordOverride ? quitPassword : null,
        startPassword: startPasswordOverride ? startPassword : null,
        usesCourseDefaults: usesDefaults,
        quitPasswordOverride: passwordOverride,
        startPasswordOverride
      };
      const saved = await requestJson(`/api/quizzes/seb-config-structured?userId=${encodeURIComponent(userId)}`, {
        method: "POST",
        headers: { "content-type": "application/json", ...actionHeaders(authToken) },
        body: JSON.stringify(body)
      });
      if (redirectForAuth(saved)) return;
      if (!saved.success && !saved.setting) {
        setError(apiMessage(saved, t("instructor.safeOnlineExamSettingsCouldNotBe")));
        return;
      }
      onSaved(saved);
    } catch (saveError) {
      setError(errorMessage(saveError, t("instructor.safeOnlineExamSettingsCouldNotBe")));
    } finally {
      setSaving(false);
    }
  }

  async function resetDefaults() {
    setSaving(true);
    setError(null);
    try {
      const saved = await requestJson(
        `/api/quizzes/${encodeURIComponent(courseId)}/${encodeURIComponent(item.id)}/seb/reset-defaults`,
        { method: "POST", headers: actionHeaders(authToken) }
      );
      if (redirectForAuth(saved)) return;
      if (!saved.success && !saved.setting) {
        setError(apiMessage(saved, t("instructor.couldNotResetQuizDefaults")));
        return;
      }
      setUsesDefaults(true);
      setUrlRules(normalizeUrlRules(courseDefaults.urlRules));
      setExternalToolIds(null);
      setQuizOnlyTools([]);
      setPasswordOverride(false);
      setQuitPassword("");
      setStartPasswordOverride(false);
      setStartPassword("");
      onReset(saved);
    } catch (resetError) {
      setError(errorMessage(resetError, t("instructor.couldNotResetQuizDefaults")));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="dialog-backdrop" role="presentation">
      <section className="dialog large" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <header className="dialog-header">
          <div>
            <span className="section-kicker">{t("instructor.quizSettings")}</span>
            <h2 id="settings-title">{item.title}</h2>
          </div>
          <button className="icon-button" onClick={onClose} title={t("instructor.closeSettings")}>
            <X size={17} />
          </button>
        </header>

        <SavedPasswordReveal
          endpoint={`/api/quizzes/${encodeURIComponent(courseId)}/${encodeURIComponent(item.id)}/passwords/reveal`}
          authToken={authToken}
        />

        {nativeApplicationPilot && (
          <NativeApplicationSelectionPanel
            key={item.id}
            courseId={courseId}
            authToken={authToken}
            contentId={item.id}
          />
        )}

        <SettingsSections
          urlRules={urlRules}
          setUrlRules={customizeUrlRules}
          courseTools={courseDefaults.externalTools}
          externalToolIds={externalToolIds}
          setExternalToolIds={customizeExternalToolIds}
          quizOnlyTools={quizOnlyTools}
          setQuizOnlyTools={(tools) => {
            setUsesDefaults(false);
            setShowToolValidationErrors(false);
            setQuizOnlyTools(tools.map((tool) => ({ ...tool, enabled: true })));
          }}
          showToolValidationErrors={showToolValidationErrors}
          quitPassword={quitPassword}
          setQuitPassword={customizeQuitPassword}
          startPassword={startPassword}
          setStartPassword={customizeStartPassword}
          passwordOverride={passwordOverride}
          setPasswordOverride={customizePasswordOverride}
          startPasswordOverride={startPasswordOverride}
          setStartPasswordOverride={customizeStartPasswordOverride}
          hasSavedPasswordOverride={setting.quitPasswordOverride === true && setting.hasQuitPassword === true}
          hasSavedStartPasswordOverride={setting.startPasswordOverride === true && setting.hasStartPassword === true}
          hasDefaultPassword={canEnableSebAssessment(undefined, courseDefaults)}
          hasDefaultStartPassword={courseDefaults.hasStartPassword === true}
          showPasswordValidationErrors={showPasswordValidationErrors}
          showUrlValidationErrors={showUrlValidationErrors}
        />

        {error && (
          <div className="notice error">
            <AlertCircle size={17} /> {error}
          </div>
        )}
        <footer className="dialog-actions">
          <button className="button secondary" onClick={resetDefaults} disabled={saving}>
            {t("instructor.resetToDefaults")}
          </button>
          <div className="dialog-action-group">
            <button className="button secondary" onClick={onClose}>
              {t("common.cancel")}
            </button>
            <button className="button primary" onClick={save} disabled={saving}>
              <Save size={16} /> {t("instructor.saveSettings")}
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}

export function SavedPasswordReveal({ endpoint, authToken }: { endpoint: string; authToken?: string }) {
  const [passwords, setPasswords] = useState<{
    start: RevealedPasswordValue;
    exit: RevealedPasswordValue;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!passwords) return;
    const timer = window.setTimeout(() => setPasswords(null), 30_000);
    return () => window.clearTimeout(timer);
  }, [passwords]);

  async function reveal() {
    setBusy(true);
    setError(null);
    try {
      const body = await requestJson(endpoint, { method: "POST", headers: actionHeaders(authToken) });
      setPasswords(body.passwords || null);
    } catch (revealError) {
      setError(errorMessage(revealError, t("instructor.savedPasswordsCouldNotBeRevealed")));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="saved-password-reveal" aria-live="polite">
      <div>
        <strong>{t("instructor.savedPasswords")}</strong>
        <small>{t("instructor.instructoronlyRevealedValuesHideAutomaticallyAfter30")}</small>
      </div>
      {!passwords ? (
        <button className="button secondary" type="button" onClick={reveal} disabled={busy}>
          <Eye size={16} /> {busy ? t("instructor.revealing") : t("instructor.revealSavedPasswords")}
        </button>
      ) : (
        <div className="saved-password-values">
          <PasswordRevealValue label={t("instructor.start")} password={passwords.start} />
          <PasswordRevealValue label={t("instructor.exit")} password={passwords.exit} />
          <button
            className="icon-button"
            type="button"
            onClick={() => setPasswords(null)}
            title={t("instructor.hidePasswords")}
          >
            <EyeOff size={16} />
          </button>
        </div>
      )}
      {error && (
        <small className="field-error" role="alert">
          {error}
        </small>
      )}
    </section>
  );
}

function PasswordRevealValue({ label, password }: { label: string; password: RevealedPasswordValue }) {
  const source =
    password.source === "assessment"
      ? t("instructor.quiz")
      : password.source === "course"
        ? t("instructor.courseDefault")
        : password.source === "managed"
          ? t("instructor.managedByServer")
          : t("instructor.notSet");
  return (
    <span className="saved-password-value">
      <strong>{label}</strong>
      <span>
        {password.value ||
          (password.source === "managed" ? t("instructor.hiddenManagedDefault") : t("instructor.notSet2"))}
      </span>
      <small>{source}</small>
    </span>
  );
}

export function PasswordRequirements({
  value,
  purpose,
  otherPassword,
  hasSavedOtherPassword = false,
  id
}: {
  value: string;
  purpose: SebPasswordPurpose;
  otherPassword?: string | null;
  hasSavedOtherPassword?: boolean;
  id: string;
}) {
  if (!value) return null;
  const state = evaluateSebPasswordRequirements(value, otherPassword);
  const otherLabel = purpose === "exit" ? "start" : "exit";
  const hasTypedOtherPassword = !!normalizeSebPassword(otherPassword);
  const requirements = [
    {
      label: formatMessage("instructor.minmaxCharactersAfterSurroundingSpacesAreRemoved", {
        min: SEB_PASSWORD_MIN_LENGTH,
        max: SEB_PASSWORD_MAX_LENGTH
      }),
      met: state.hasAllowedLength
    },
    { label: t("instructor.atLeast5DifferentLettersOrNumbers"), met: state.hasEnoughDistinctCharacters },
    { label: t("instructor.noCommonWordsSequencesOrRepeatedPatterns"), met: state.avoidsPredictablePatterns },
    { label: t("instructor.noControlOrInvisibleFormattingCharacters"), met: state.hasNoControlCharacters },
    {
      label:
        hasSavedOtherPassword && !hasTypedOtherPassword
          ? otherLabel === "start"
            ? t("instructor.differentFromTheSavedStartPasswordChecked")
            : t("instructor.differentFromTheSavedExitPasswordChecked")
          : otherLabel === "start"
            ? t("instructor.differentFromTheStartPassword")
            : t("instructor.differentFromTheExitPassword"),
      met: state.differsFromOtherPassword && (!hasSavedOtherPassword || hasTypedOtherPassword),
      pending: hasSavedOtherPassword && !hasTypedOtherPassword
    }
  ];
  return (
    <div className="password-requirements" id={id} aria-live="polite">
      <strong>{t("instructor.passwordRequirements")}</strong>
      <ul>
        {requirements.map((requirement) => (
          <li className={clsx(requirement.met && "met", requirement.pending && "pending")} key={requirement.label}>
            <span aria-hidden="true">{requirement.met ? <Check size={13} /> : null}</span>
            {requirement.label}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function passwordValidationMessage(
  value: string | null | undefined,
  purpose: SebPasswordPurpose,
  options: {
    required?: boolean;
    otherPassword?: string | null;
  } = {}
): string | null {
  const violation = sebPasswordPolicyViolation(value);
  const normalized = normalizeSebPassword(value);
  if (violation === "control-character") {
    return sebPasswordPolicyMessage(purpose, violation, getLocale());
  }
  if (!normalized) {
    return options.required
      ? purpose === "exit"
        ? t("instructor.enterACourseExitPasswordBeforeContinuing")
        : t("instructor.enterAStartPasswordBeforeContinuing")
      : null;
  }
  if (violation) {
    return sebPasswordPolicyMessage(purpose, violation, getLocale());
  }
  if (!evaluateSebPasswordRequirements(normalized, options.otherPassword).differsFromOtherPassword) {
    return t("instructor.startAndExitPasswordsMustBeDifferent");
  }
  return null;
}

export function coursePasswordValidationMessage(
  draft: CourseSebDefaults,
  startPasswordEnabled: boolean,
  requireExitPassword = false
): string | null {
  const hasSavedStartPassword = draft.hasStartPassword === true;
  const hasSavedExitPassword = draft.hasEffectiveQuitPassword === true || draft.hasQuitPassword === true;
  if (startPasswordEnabled) {
    const startError = passwordValidationMessage(draft.startPassword, "start", {
      required: !hasSavedStartPassword,
      otherPassword: draft.quitPassword
    });
    if (startError) return startError;
  }
  return passwordValidationMessage(draft.quitPassword, "exit", {
    required: requireExitPassword && !hasSavedExitPassword,
    otherPassword: startPasswordEnabled ? draft.startPassword : null
  });
}
