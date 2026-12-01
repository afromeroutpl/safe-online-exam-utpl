import type { BootstrapPayload } from "../types.js";
import { DEFAULT_LOCALE, resolveLocale, type Locale } from "../../shared/i18n/index.js";

type LocalizedBootstrapPayload = BootstrapPayload & {
  locale: Locale;
};

function fallbackBootstrap(): LocalizedBootstrapPayload {
  return {
    view: "teacher",
    locale: DEFAULT_LOCALE,
    data: {}
  };
}

export function readBootstrap(): LocalizedBootstrapPayload {
  const element = document.getElementById("seb-bootstrap");

  if (!element?.textContent) {
    return fallbackBootstrap();
  }

  try {
    const value = JSON.parse(element.textContent) as Partial<BootstrapPayload>;

    if (typeof value.view !== "string" || !value.data || typeof value.data !== "object") {
      return fallbackBootstrap();
    }

    return {
      view: value.view,
      locale: resolveLocale(value.locale),
      data: value.data
    };
  } catch {
    return fallbackBootstrap();
  }
}
