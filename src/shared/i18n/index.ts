import { en } from "./locales/en.js";
import { es } from "./locales/es.js";

import type { Locale, TranslationCatalog, TranslationKey } from "./types.js";

export type { Locale, TranslationCatalog, TranslationKey } from "./types.js";

export const DEFAULT_LOCALE: Locale = "en";

const catalogs: Record<Locale, TranslationCatalog> = {
  en,
  es
};

export function resolveLocale(value: unknown): Locale {
  if (typeof value !== "string") {
    return DEFAULT_LOCALE;
  }

  const normalized = value.trim().toLowerCase().replace(/_/gu, "-");

  const language = normalized.split("-")[0];

  return language === "es" || language === "en" ? language : DEFAULT_LOCALE;
}

export function translate(locale: Locale, key: TranslationKey): string {
  return catalogs[locale][key];
}

export function createTranslator(locale: Locale) {
  return (key: TranslationKey): string => {
    return translate(locale, key);
  };
}

export function formatTranslation(
  locale: Locale,
  key: TranslationKey,
  values: Record<string, string | number>
): string {
  return translate(locale, key).replace(/\{([A-Za-z][A-Za-z0-9]*)\}/gu, (match: string, name: string) =>
    Object.hasOwn(values, name) ? String(values[name]) : match
  );
}
