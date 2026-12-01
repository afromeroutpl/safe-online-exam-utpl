import { t } from "../../lib/i18n.js";
import { formatMessage } from "../../lib/i18n-format.js";
import { BookOpen, Check, ExternalLink } from "lucide-react";
import { BrandMark } from "../../components/brand-mark.js";

export function ServiceStatusPage({ data }: { data: Record<string, any> }) {
  const commit = typeof data.sourceCommitSha === "string" ? data.sourceCommitSha : "";
  const diff = typeof data.sourceDiffSha === "string" ? data.sourceDiffSha : "";
  return (
    <main className="app-shell service-shell">
      <header className="topbar">
        <div className="topbar-title">
          <BrandMark />
          <div>
            <h1>Safe Online Exam</h1>
            <p>{t("admin.serviceDescription")}</p>
          </div>
        </div>
        <div className="stat-pill active">
          <span>{t("admin.serviceStatus")}</span>
          <strong>{t("admin.serviceUp")}</strong>
        </div>
      </header>
      <section className="work-surface service-status-panel">
        <div className="service-status-main">
          <div className="message-icon">
            <Check size={22} />
          </div>
          <span className="section-kicker">{t("admin.serviceStatusTitle")}</span>
          <h2>{t("admin.serviceRunning")}</h2>
          <p>{t("admin.serviceLaunch")}</p>
        </div>
        {data.enabled === true && (
          <aside className="testbed-status" aria-label={t("admin.testbedAria")}>
            <span className="section-kicker">{t("admin.testbed")}</span>
            <dl>
              <div>
                <dt>{t("admin.commit")}</dt>
                <dd title={commit}>{commit ? commit.slice(0, 12) : t("admin.unknown")}</dd>
              </div>
              <div>
                <dt>{t("admin.source")}</dt>
                <dd>
                  {data.sourceWorktreeState === "dirty"
                    ? formatMessage("admin.workingTree", { hash: diff.slice(0, 12) })
                    : data.sourceRef}
                </dd>
              </div>
              <div>
                <dt>{t("admin.revision")}</dt>
                <dd>{data.revision || t("admin.pendingRevision")}</dd>
              </div>
              <div>
                <dt>{t("admin.diagnostics")}</dt>
                <dd>{data.diagnostics?.detectorTracing === true ? t("admin.tracingOn") : t("admin.tracingOff")}</dd>
              </div>
            </dl>
          </aside>
        )}
      </section>
    </main>
  );
}

export function AdminSetupPage({ data }: { data: Record<string, any> }) {
  const detailed = data.detailed === true;
  const checks = [
    [t("admin.health"), data.healthUrl],
    [t("admin.ltiConfig"), data.ltiConfigUrl],
    [t("admin.publicKeys"), data.jwksUrl],
    [t("admin.detectorScript"), data.detectorUrl]
  ].filter((entry): entry is [string, string] => typeof entry[1] === "string");

  return (
    <main className="app-shell service-shell setup-center">
      <header className="topbar">
        <div className="topbar-title">
          <BrandMark />
          <div>
            <h1>{t("admin.setupTitle")}</h1>
            <p>{t("admin.setupSubtitle")}</p>
          </div>
        </div>
        <a className="button secondary" href={detailed ? "/setup" : "/setup/guide"}>
          <BookOpen size={16} /> {detailed ? t("admin.setupOverview") : t("admin.detailedGuide")}
        </a>
      </header>

      <section className="onboarding-card admin-intro" aria-labelledby="setup-start-title">
        <div>
          <span className="section-kicker">{t("admin.startHere")}</span>
          <h2 id="setup-start-title">{t("admin.setupRolesTitle")}</h2>
          <p>{t("admin.checksHelp")}</p>
        </div>
        <div className="setup-link-list">
          {checks.map(([label, href]) => (
            <a className="button secondary compact" href={href} target="_blank" rel="noreferrer" key={label}>
              <ExternalLink size={15} /> {label}
            </a>
          ))}
        </div>
      </section>

      <section className="setup-role-grid" aria-label={t("admin.setupResponsibilities")}>
        <article className="work-surface setup-role-card">
          <span className="section-kicker">{t("admin.role")}</span>
          <h2>{t("admin.canvasAdmin")}</h2>
          <strong>{t("admin.installVerify")}</strong>
          <p>{t("admin.adminSetupHelp")}</p>
          <strong>{t("admin.adminScopes")}</strong>
          <code>{t("admin.scopeDescription")}</code>
          <strong>{t("admin.studentScope")}</strong>
          <code>url:GET|/api/v1/login/session_token</code>
        </article>
        <article className="work-surface setup-role-card">
          <span className="section-kicker">{t("admin.role")}</span>
          <h2>{t("admin.instructor")}</h2>
          <strong>{t("admin.prepareCourse")}</strong>
          <p>{t("admin.instructorSetupHelp")}</p>
        </article>
        <article className="work-surface setup-role-card">
          <span className="section-kicker">{t("admin.role")}</span>
          <h2>{t("admin.student")}</h2>
          <strong>{t("admin.connectCheck")}</strong>
          <p>{t("admin.studentSetupHelp")}</p>
        </article>
      </section>

      {detailed && (
        <section className="work-surface setup-guide-detail">
          <h2>{t("admin.rolloutOrder")}</h2>
          <ol>
            <li>{t("admin.deployStep")}</li>
            <li>
              {t("admin.apiKeyStep")} <code>{data.toolUrl}/api/oauth2callback</code>.
            </li>
            <li>{t("admin.ltiStep")}</li>
            <li>{t("admin.adminTestStep")}</li>
            <li>{t("admin.detectorStep")}</li>
          </ol>
        </section>
      )}
    </main>
  );
}
