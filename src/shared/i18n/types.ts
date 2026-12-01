import type { en } from "./locales/en.js";

export const SUPPORTED_LOCALES = ["en", "es"] as const;

export type Locale = (typeof SUPPORTED_LOCALES)[number];

export type TranslationKey = keyof typeof en;

export type TranslationCatalog = Record<TranslationKey, string>;
