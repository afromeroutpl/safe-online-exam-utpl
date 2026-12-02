import { formatTranslation, translate, type TranslationKey } from "../../shared/i18n/index.js";
import { resolveAppLocale } from "../config/app-config.js";

export function serverMessage(key: TranslationKey, values?: Record<string, string | number>): string {
  const locale = resolveAppLocale();
  return values ? formatTranslation(locale, key, values) : translate(locale, key);
}
