import { createTranslator, type Locale, type TranslationKey } from "../../shared/i18n/index.js";

import { readBootstrap } from "./bootstrap.js";

export function getLocale(): Locale {
  return readBootstrap().locale;
}

export function useTranslator() {
  return createTranslator(getLocale());
}

export function t(key: TranslationKey): string {
  return createTranslator(getLocale())(key);
}
