import { t } from "../../lib/i18n.js";
import { formatMessage } from "../../lib/i18n-format.js";
import { Shield } from "lucide-react";
import clsx from "clsx";
import type { RevealedSecrets } from "../../types.js";

export function SecretPanel({ secret, compact = false }: { secret?: RevealedSecrets; compact?: boolean }) {
  if (!secret) return null;
  return (
    <div className={clsx("admin-secret-panel", compact && "compact")}>
      <Shield size={16} />
      {secret.values.length ? (
        secret.values.map((item) => (
          <span key={item.label}>
            <small>{item.label}</small>
            <code>{item.value}</code>
            {item.source && <em>{item.source}</em>}
          </span>
        ))
      ) : (
        <span>{t("admin.secretEmpty")}</span>
      )}
      <small className="admin-secret-expiry">
        {formatMessage("admin.secretExpiry", {
          seconds: Math.max(0, Math.ceil((secret.expiresAt - Date.now()) / 1000))
        })}
      </small>
    </div>
  );
}
