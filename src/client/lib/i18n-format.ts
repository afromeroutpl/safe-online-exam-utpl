import { formatTranslation, type TranslationKey } from "../../shared/i18n/index.js";
import { getLocale } from "./i18n.js";

export function formatMessage(key: TranslationKey, values: Record<string, string | number>): string {
  return formatTranslation(getLocale(), key, values);
}
