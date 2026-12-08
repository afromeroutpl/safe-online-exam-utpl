import { formatMessage } from "../../lib/i18n-format.js";
import { t } from "../../lib/i18n.js";
import { Calculator, ChevronDown, Copy, PlayCircle, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import clsx from "clsx";
import type {
  ExternalToolAccessRule,
  ExternalToolConfig,
  SebUrlRule,
  SebUrlRuleMatch
} from "../../../shared/models.js";
import {
  isYouTubeVideoTool,
  isZoomSupervisionUrl,
  isYouTubeUrl,
  normalizeCourseExternalTools,
  normalizeYouTubeVideoUrl,
  normalizeUrlRules,
  YOUTUBE_VIDEO_TOOL_PRESET
} from "../../../shared/models.js";
import { newCustomTool, newToolAccessRule, newYoutubeVideoTool } from "../../lib/settings.js";

export function UrlRuleEditor({
  rules,
  onChange,
  disabled = false,
  showValidationErrors = false
}: {
  rules: SebUrlRule[];
  onChange: (rules: SebUrlRule[]) => void;
  disabled?: boolean;
  showValidationErrors?: boolean;
}) {
  const update = (id: string, patch: Partial<SebUrlRule>) =>
    onChange(rules.map((rule) => (rule.id === id ? { ...rule, ...patch } : rule)));

  return (
    <div className="rule-list">
      {rules.map((rule) => {
        const validationError = urlRuleValidationMessage(rule, showValidationErrors);
        return (
          <div className="rule-row url-rule-row" key={rule.id}>
            <select
              value={rule.match}
              disabled={disabled}
              onChange={(event) =>
                update(rule.id, {
                  match: event.target.value as SebUrlRuleMatch,
                  ...(event.target.value !== "exact" ? { shortcut: undefined } : {})
                })
              }
            >
              <option value="domain">{t("tools.anyUrlOnDomain")}</option>
              <option value="exact">{t("tools.exactUrl")}</option>
            </select>
            <div className="rule-value-field">
              <input
                value={rule.value}
                disabled={disabled}
                aria-invalid={!!validationError}
                onChange={(event) => update(rule.id, { value: event.target.value })}
                placeholder={rule.match === "exact" ? "https://example.edu/resource" : "example.edu"}
              />
              {rule.match === "exact" && (
                <>
                  <label className="native-confirmation">
                    <input
                      type="checkbox"
                      checked={!!rule.shortcut}
                      disabled={disabled}
                      onChange={(event) =>
                        update(rule.id, { shortcut: event.target.checked ? { label: "", kind: "web" } : undefined })
                      }
                    />
                    <span>{t("tools.showUrlShortcut")}</span>
                  </label>
                  {rule.shortcut && (
                    <>
                      <input
                        value={rule.shortcut.label}
                        maxLength={100}
                        disabled={disabled}
                        aria-label={t("tools.urlShortcutLabel")}
                        placeholder={t("tools.urlShortcutLabel")}
                        onChange={(event) =>
                          update(rule.id, { shortcut: { ...rule.shortcut!, label: event.target.value } })
                        }
                      />
                      <select
                        value={rule.shortcut.kind}
                        disabled={disabled}
                        aria-label={t("tools.urlShortcutKind")}
                        onChange={(event) =>
                          update(rule.id, {
                            shortcut: {
                              ...rule.shortcut!,
                              kind: event.target.value === "zoom-supervision" ? "zoom-supervision" : "web"
                            }
                          })
                        }
                      >
                        <option value="web">{t("tools.urlShortcutWeb")}</option>
                        <option value="zoom-supervision">{t("tools.urlShortcutZoom")}</option>
                      </select>
                      <small className="field-help">{t("tools.urlShortcutHelp")}</small>
                    </>
                  )}
                </>
              )}
              {validationError && <small className="field-error">{validationError}</small>}
            </div>
            <button
              className="icon-button"
              type="button"
              disabled={disabled}
              onClick={() => onChange(rules.filter((entry) => entry.id !== rule.id))}
              title={t("tools.removeUrl")}
            >
              <Trash2 size={16} />
            </button>
          </div>
        );
      })}
      {rules.length === 0 && <p className="empty-line">{t("tools.noExtraUrlsConfigured")}</p>}
    </div>
  );
}

export function ToolEditor({
  tools,
  onChange,
  disabled = false,
  showValidationErrors = false,
  copyableToolIds,
  onCopyTool
}: {
  tools: ExternalToolConfig[];
  onChange: (tools: ExternalToolConfig[]) => void;
  disabled?: boolean;
  showValidationErrors?: boolean;
  copyableToolIds?: ReadonlySet<string>;
  onCopyTool?: (tool: ExternalToolConfig) => void;
}) {
  const [expandedToolIds, setExpandedToolIds] = useState<string[]>([]);
  const update = (id: string, patch: Partial<ExternalToolConfig>) =>
    onChange(tools.map((tool) => (tool.id === id ? { ...tool, ...patch } : tool)));
  const toggleExpanded = (id: string) =>
    setExpandedToolIds((current) =>
      current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id]
    );
  const addTool = () => {
    const tool = newCustomTool();
    onChange([...tools, tool]);
    setExpandedToolIds((current) => [...current, tool.id]);
  };
  const addYoutubeVideo = () => {
    const tool = newYoutubeVideoTool();
    onChange([...tools, tool]);
    setExpandedToolIds((current) => [...current, tool.id]);
  };

  return (
    <div className="tool-list">
      <div className="tool-list-intro">
        <p>{t("tools.addThePageStudentsShouldOpenThen")}</p>
        <div className="tool-list-actions">
          <button className="button secondary small" type="button" disabled={disabled} onClick={addTool}>
            <Plus size={14} /> {t("tools.addTool")}
          </button>
          <button className="button secondary small" type="button" disabled={disabled} onClick={addYoutubeVideo}>
            <PlayCircle size={14} /> {t("tools.addYoutubeVideo")}
          </button>
        </div>
      </div>
      {tools.map((tool) => {
        const expanded = expandedToolIds.includes(tool.id);
        const definitionLocked = disabled || tool.managedByAdmin === true;
        const detailId = `tool-details-${tool.id}`;
        const youtubeVideo = isYouTubeVideoDefinition(tool);
        const startUrlError = youtubeVideo
          ? youtubeVideoValidationMessage(tool.url, showValidationErrors)
          : toolStartUrlValidationMessage(tool.url, showValidationErrors);
        return (
          <article className={clsx("tool-card", expanded && "expanded")} key={tool.id}>
            <header className="tool-card-header">
              <label className="tool-enabled">
                <input
                  type="checkbox"
                  checked={tool.enabled}
                  disabled={disabled}
                  onChange={(event) => update(tool.id, { enabled: event.target.checked })}
                />
                <span className="tool-icon">{youtubeVideo ? <PlayCircle size={16} /> : <Calculator size={16} />}</span>
                <span>
                  <strong>{tool.label || t("tools.newCustomTool")}</strong>
                  <small>{tool.enabled ? t("tools.enabledByDefault") : t("tools.disabledByDefault")}</small>
                </span>
              </label>
              <div className="tool-card-summary-actions">
                <span
                  className={clsx("tool-badge", tool.managedByAdmin ? "school" : tool.preset ? "preset" : "custom")}
                >
                  {tool.managedByAdmin
                    ? t("tools.schoolPreset")
                    : youtubeVideo
                      ? t("tools.video")
                      : tool.preset
                        ? t("tools.preloaded")
                        : t("tools.custom")}
                </span>
                <small className="tool-access-summary">{toolAccessSummary(tool)}</small>
                <button
                  className="tool-expand-button"
                  type="button"
                  aria-expanded={expanded}
                  aria-controls={detailId}
                  onClick={() => toggleExpanded(tool.id)}
                >
                  {expanded ? t("common.close") : tool.managedByAdmin ? t("tools.view") : t("common.edit")}{" "}
                  <ChevronDown size={16} />
                </button>
              </div>
            </header>

            {expanded && (
              <div className="tool-card-details" id={detailId}>
                <div className="tool-custom-fields">
                  <label>
                    {t("tools.name")}
                    <input
                      value={tool.label}
                      disabled={definitionLocked}
                      onChange={(event) => update(tool.id, { label: event.target.value })}
                      placeholder={t("tools.toolName")}
                    />
                  </label>
                  <label>
                    {youtubeVideo ? t("admin.videoLink") : t("admin.startPage")}
                    <input
                      value={tool.url}
                      disabled={definitionLocked}
                      aria-invalid={!!startUrlError}
                      onChange={(event) => update(tool.id, { url: event.target.value })}
                      placeholder={youtubeVideo ? t("admin.pasteVideo") : "https://example.edu/tool"}
                    />
                    <small>
                      {youtubeVideo ? t("tools.pasteAWatchShareShortsOrEmbed") : t("tools.thisIsThePageStudentsOpenIt")}
                    </small>
                    {startUrlError && <small className="field-error">{startUrlError}</small>}
                  </label>
                </div>

                {youtubeVideo ? (
                  <section className="tool-access-list youtube-video-policy">
                    <div>
                      <strong>{t("tools.videoonlyAccess")}</strong>
                      <small>{t("tools.theSecureBrowserPermitsOnlyTheEmbedded")}</small>
                    </div>
                    <p className="tool-launch-url">
                      <span>{t("admin.videoPlayer")}</span>
                      <code>{normalizeYouTubeVideoUrl(tool.url) || t("tools.pasteAValidYoutubeVideoLink")}</code>
                    </p>
                    <p className="tool-blocked-note">{t("tools.privateAgerestrictedOrSigninrequiredVideosWillNot")}</p>
                  </section>
                ) : (
                  <section className="tool-access-list">
                    <div className="tool-access-heading">
                      <div>
                        <strong>{t("admin.extraPages")}</strong>
                        <small>{t("admin.extraPagesHelp")}</small>
                      </div>
                      <button
                        className="button secondary small"
                        type="button"
                        disabled={definitionLocked}
                        onClick={() =>
                          update(tool.id, {
                            allowedRules: [...(tool.allowedRules || []), newToolAccessRule()]
                          })
                        }
                      >
                        <Plus size={14} /> {t("admin.addLocation")}
                      </button>
                    </div>
                    <p className="tool-launch-url">
                      <span>{t("admin.startPage")}</span>
                      <code>{tool.url || t("admin.secureAddress")}</code>
                    </p>
                    {(tool.allowedRules || []).map((rule) => (
                      <ToolAccessRuleEditor
                        disabled={definitionLocked}
                        key={rule.id}
                        rule={rule}
                        startUrl={tool.url}
                        showValidationErrors={showValidationErrors}
                        onChange={(patch) =>
                          update(tool.id, {
                            allowedRules: (tool.allowedRules || []).map((entry) =>
                              entry.id === rule.id ? { ...entry, ...patch } : entry
                            )
                          })
                        }
                        onRemove={() =>
                          update(tool.id, {
                            allowedRules: (tool.allowedRules || []).filter((entry) => entry.id !== rule.id)
                          })
                        }
                      />
                    ))}
                    {(tool.allowedRules || []).length === 0 && (
                      <p className="empty-line">{t("tools.noAdditionalResourcePaths")}</p>
                    )}
                    <p className="tool-blocked-note">
                      {tool.managedByAdmin
                        ? t("tools.thisDefinitionIsManagedByYourCanvas")
                        : t("tools.anythingNotListedHereIsBlockedIncluding")}
                    </p>
                  </section>
                )}

                {!tool.managedByAdmin && (
                  <footer className="tool-card-actions">
                    {onCopyTool && (
                      <button
                        className="button secondary small"
                        disabled={disabled || !copyableToolIds?.has(tool.id)}
                        type="button"
                        title={
                          copyableToolIds?.has(tool.id)
                            ? t("tools.duplicateThisToolInOtherInstructorCourses")
                            : t("tools.saveCourseDefaultsBeforeDuplicatingANew")
                        }
                        onClick={() => onCopyTool(tool)}
                      >
                        <Copy size={14} /> {t("tools.duplicateToCourses")}
                      </button>
                    )}
                    <button
                      className="button danger small"
                      disabled={disabled}
                      type="button"
                      onClick={() => onChange(tools.filter((entry) => entry.id !== tool.id))}
                    >
                      <Trash2 size={14} /> {t("tools.removeTool")}
                    </button>
                  </footer>
                )}
              </div>
            )}
          </article>
        );
      })}
      {tools.length === 0 && <p className="empty-line">{t("tools.noToolsConfigured")}</p>}
    </div>
  );
}

export function ToolAccessRuleEditor({
  rule,
  startUrl,
  showValidationErrors = false,
  onChange,
  onRemove,
  disabled
}: {
  rule: ExternalToolAccessRule;
  startUrl: string;
  showValidationErrors?: boolean;
  onChange: (patch: Partial<ExternalToolAccessRule>) => void;
  onRemove: () => void;
  disabled: boolean;
}) {
  const changeMatch = (match: ExternalToolAccessRule["match"]) => {
    onChange({
      match,
      ...(match === "domain" ? { broadDomainConfirmed: false } : { broadDomainConfirmed: undefined })
    });
  };

  const changeValue = (value: string) => onChange({ value });
  const addressLabel = rule.match === "domain" ? t("tools.websiteAddress") : t("tools.addressToAllow");
  const addressPlaceholder =
    rule.match === "domain"
      ? "example.edu"
      : rule.match === "path"
        ? "https://example.edu/help"
        : "https://example.edu/page";
  const validationMessage = toolAccessValidationMessage(rule, showValidationErrors);
  const addressIsValid = validationMessage === null;
  const externalHost = externalResourceHost(rule, startUrl);

  return (
    <fieldset className={clsx("tool-access-rule", rule.match === "domain" && "broad")}>
      <legend>{t("tools.whatShouldStudentsBeAbleToOpen")}</legend>
      <div className="tool-access-scope-options">
        <label className={clsx("tool-access-scope", rule.match === "exact" && "selected")}>
          <input
            type="radio"
            name={`tool-access-scope-${rule.id}`}
            checked={rule.match === "exact"}
            disabled={disabled}
            onChange={() => changeMatch("exact")}
          />
          <span>
            <strong>{t("tools.thisOnePageOrFile")}</strong>
            <small>{t("tools.oneSpecificLink")}</small>
          </span>
        </label>
        <label className={clsx("tool-access-scope", rule.match === "path" && "selected")}>
          <input
            type="radio"
            name={`tool-access-scope-${rule.id}`}
            checked={rule.match === "path"}
            disabled={disabled}
            onChange={() => changeMatch("path")}
          />
          <span>
            <strong>{t("tools.thisAddressAndRelatedLinks")}</strong>
            <small>{t("tools.anythingUnderOneWebAddress")}</small>
          </span>
        </label>
        <label className={clsx("tool-access-scope", rule.match === "domain" && "selected", "broad")}>
          <input
            type="radio"
            name={`tool-access-scope-${rule.id}`}
            checked={rule.match === "domain"}
            disabled={disabled}
            onChange={() => changeMatch("domain")}
          />
          <span>
            <strong>{t("tools.thisWholeWebsite")}</strong>
            <small>{t("tools.useOnlyWhenOneLinkIsNot")}</small>
          </span>
        </label>
      </div>
      <div className="tool-access-address">
        <label>
          {addressLabel}
          <input
            value={displayToolAccessValue(rule)}
            disabled={disabled}
            aria-invalid={!addressIsValid}
            onChange={(event) => changeValue(event.target.value)}
            placeholder={addressPlaceholder}
          />
        </label>
        {!disabled && (
          <button
            className="icon-button"
            type="button"
            onClick={onRemove}
            title={t("tools.removeThisLocation")}
            aria-label={t("tools.removeThisLocation")}
          >
            <Trash2 size={16} />
          </button>
        )}
      </div>
      {!!rule.value && !addressIsValid && <p className="field-error">{validationMessage}</p>}
      <p className="tool-access-preview">{toolAccessPreview(rule)}</p>
      {externalHost && (
        <p className="tool-access-external-note" role="status">
          {t("tools.thisIsHostedBy")} <strong>{externalHost}</strong>
          {t("tools.notTheStartPagesWebsiteStudentsWill")}
        </p>
      )}
      {rule.match === "domain" && (
        <label className="tool-access-confirmation">
          <input
            type="checkbox"
            checked={rule.broadDomainConfirmed === true}
            disabled={disabled}
            onChange={(event) => onChange({ broadDomainConfirmed: event.target.checked })}
          />
          <span>{t("tools.iUnderstandThisLetsStudentsOpenAny")}</span>
        </label>
      )}
    </fieldset>
  );
}

function displayToolAccessValue(rule: ExternalToolAccessRule): string {
  return rule.match === "path" ? rule.value.replace(/\/\*$/u, "") : rule.value;
}

function urlRuleValidationMessage(rule: SebUrlRule, required = false): string | null {
  const value = rule.value.trim();
  if (!value) {
    return required ? t("tools.enterTheWebsiteOrExactPageStudents") : null;
  }
  if (rule.match === "regex" || value.includes("*")) {
    return t("tools.useAConcreteWebsiteOrExactHttps");
  }
  if (rule.match === "exact") {
    try {
      const parsed = new URL(value);
      if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.port) {
        return t("tools.useACompleteHttpsAddressWithoutA");
      }
    } catch {
      return t("tools.enterACompleteHttpsAddressSuchAs");
    }
  }
  if (rule.match === "domain" && (value.includes("://") || value.includes("/") || value.includes(":"))) {
    return t("tools.enterOnlyAConcreteHostnameSuchAs");
  }
  if (rule.shortcut && !rule.shortcut.label.trim()) return t("tools.urlShortcutLabelRequired");
  if (rule.shortcut?.kind === "zoom-supervision" && !isZoomSupervisionUrl(value))
    return t("tools.urlShortcutInvalidZoom");
  return normalizeUrlRules([rule]).length === 1
    ? null
    : rule.match === "domain"
      ? t("tools.enterAConcretePublicHostnameSuchAs")
      : t("tools.enterACompleteHttpsAddressSuchAs");
}

export function urlRulesValidationMessage(rules: SebUrlRule[]): string | null {
  for (const [index, rule] of rules.entries()) {
    const error = urlRuleValidationMessage(rule, true);
    if (error) return formatMessage("tools.allowedWebsiteIndexError", { index: index + 1, error });
  }
  return null;
}

export function toolStartUrlValidationMessage(value: string, required = false): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return required ? t("tools.enterTheHttpsPageStudentsShouldOpen") : null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.port) {
      return t("tools.useACompleteHttpsAddressWithoutA");
    }
    if (isYouTubeUrl(value)) {
      return t("tools.useAddYoutubeVideoForAVideo");
    }
    return null;
  } catch {
    return t("tools.enterACompleteHttpsAddressSuchAs2");
  }
}

export function isYouTubeVideoDefinition(tool: Pick<ExternalToolConfig, "preset">): boolean {
  return tool.preset === YOUTUBE_VIDEO_TOOL_PRESET;
}

export function youtubeVideoValidationMessage(value: string, required = false): string | null {
  if (!value.trim()) {
    return required ? t("tools.pasteAYoutubeWatchShareShortsOr") : null;
  }
  return normalizeYouTubeVideoUrl(value) ? null : t("tools.useOneYoutubeVideoLinkSuchAs");
}

function toolAccessValidationMessage(rule: ExternalToolAccessRule, required = false): string | null {
  const value = displayToolAccessValue(rule).trim();
  if (!value) {
    return required ? t("tools.enterThePageFileOrWebsiteStudents") : null;
  }
  try {
    const candidate = rule.match === "domain" && !value.includes("://") ? `https://${value}` : value;
    const parsed = new URL(candidate);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.port) {
      return t("tools.useACompleteHttpsAddressWithoutA");
    }
    if (isYouTubeUrl(value)) {
      return t("tools.useAddYoutubeVideoForAVideo2");
    }
    if (rule.match === "path" && (parsed.pathname === "/" || parsed.search || parsed.hash)) {
      return t("tools.chooseASpecificAddressBelowTheWebsite");
    }
    if (rule.match === "domain" && (parsed.pathname !== "/" || parsed.search || parsed.hash)) {
      return t("tools.forAWholeWebsiteEnterOnlyIts");
    }
    if (rule.match === "domain" && rule.broadDomainConfirmed !== true) {
      return t("tools.confirmThatStudentsMayUseThisWhole");
    }
    return null;
  } catch {
    return t("tools.enterACompleteHttpsAddressSuchAs3");
  }
}

export function externalToolsValidationMessage(tools: ExternalToolConfig[]): string | null {
  for (const tool of tools) {
    const label = tool.label.trim() || t("tools.thisTool");
    const startError = isYouTubeVideoDefinition(tool)
      ? youtubeVideoValidationMessage(tool.url, true)
      : toolStartUrlValidationMessage(tool.url, true);
    if (startError) {
      return `${label}: ${startError}`;
    }
    for (const rule of tool.allowedRules || []) {
      const accessError = toolAccessValidationMessage(rule, true);
      if (accessError) {
        return `${label}: ${accessError}`;
      }
    }
  }
  return null;
}

function toolAccessPreview(rule: ExternalToolAccessRule): string {
  const value = displayToolAccessValue(rule).trim() || t("tools.theAddressAbove");
  if (rule.match === "exact") {
    return formatMessage("tools.studentsCanOpenOnlyValue", { value });
  }
  if (rule.match === "path") {
    return formatMessage("tools.studentsCanOpenValueAndLinksBelow", { value });
  }
  return formatMessage("tools.studentsCanOpenAnyHttpsPageOn", { value });
}

function externalResourceHost(rule: ExternalToolAccessRule, startUrl: string): string | null {
  const resourceValue = displayToolAccessValue(rule).trim();
  if (!resourceValue || !startUrl.trim()) {
    return null;
  }
  try {
    const startHost = new URL(startUrl).hostname.replace(/^www\./u, "").toLowerCase();
    const resourceUrl =
      rule.match === "domain" && !resourceValue.includes("://") ? `https://${resourceValue}` : resourceValue;
    const resourceHost = new URL(resourceUrl).hostname.replace(/^www\./u, "").toLowerCase();
    return resourceHost && resourceHost !== startHost ? resourceHost : null;
  } catch {
    return null;
  }
}

function toolAccessSummary(tool: ExternalToolConfig): string {
  if (isYouTubeVideoTool(tool)) {
    return t("tools.onePublicVideo");
  }
  const count = tool.allowedRules?.length || 0;
  return count === 0
    ? t("tools.startPageOnly")
    : count === 1
      ? formatMessage("tools.countAdditionalLocation", { count })
      : formatMessage("tools.countAdditionalLocations", { count });
}

export function QuizToolSelector({
  tools,
  selectedIds,
  onChange
}: {
  tools: ExternalToolConfig[];
  selectedIds: string[] | null;
  onChange: (ids: string[] | null) => void;
}) {
  const catalog = normalizeCourseExternalTools(tools);
  const selected = new Set(selectedIds || catalog.filter((tool) => tool.enabled).map((tool) => tool.id));
  const update = (tool: ExternalToolConfig, enabled: boolean) => {
    const next = new Set(selected);
    if (enabled) next.add(tool.id);
    else next.delete(tool.id);
    onChange(Array.from(next));
  };

  return (
    <div className="quiz-tool-selector">
      <div className="quiz-tool-selector-copy">
        <p>
          {selectedIds === null
            ? t("tools.thisQuizUsesTheCourseDefaultsCheck")
            : t("tools.thisQuizHasItsOwnToolSelection")}
        </p>
        {selectedIds !== null && (
          <button className="button secondary small" type="button" onClick={() => onChange(null)}>
            {t("tools.resetToCourseDefaults")}
          </button>
        )}
      </div>
      <div className="quiz-tool-list">
        {catalog.map((tool) => (
          <label className="quiz-tool-option" key={tool.id}>
            <input
              type="checkbox"
              checked={selected.has(tool.id)}
              onChange={(event) => update(tool, event.target.checked)}
            />
            <span>
              <strong>{tool.label}</strong>
              <small>
                {selectedIds === null
                  ? tool.enabled
                    ? t("tools.courseDefaultEnabled")
                    : t("tools.courseDefaultDisabled")
                  : tool.url}
              </small>
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}
