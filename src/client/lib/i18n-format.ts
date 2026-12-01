import type { TranslationKey } from "../../shared/i18n/index.js";
import { t } from "./i18n.js";

export function formatMessage(key: TranslationKey, values: Record<string, string | number>): string {
  return t(key).replace(/\{([A-Za-z][A-Za-z0-9]*)\}/gu, (match: string, name: string) =>
    Object.hasOwn(values, name) ? String(values[name]) : match
  );
}
