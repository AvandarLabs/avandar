import { i18n, setupI18n } from "@lingui/core";
import { DEFAULT_LOCALE } from "./locales";
import type { SupportedLocale } from "./locales";
import type { I18n, Messages } from "@lingui/core";

/**
 * Dynamically imports a compiled catalog. Catalogs are produced by
 * `pnpm translations` and emitted to
 * `src/i18n/locales/<locale>/messages.{ts,js}`.
 */
async function _loadMessages(locale: SupportedLocale): Promise<Messages> {
  const { messages } = await import(`./locales/${locale}/messages.ts`);
  return messages;
}

/** Loads a compiled catalog and activates it on the shared i18n instance. */
export async function activateLocale(locale: SupportedLocale): Promise<void> {
  i18n.loadAndActivate({ locale, messages: await _loadMessages(locale) });
}

/**
 * Loads an i18n instance for one language without changing the app's own.
 * Rejects when the catalog cannot be loaded.
 *
 * Use it for a sentence that must be in another language than the app, for
 * example a chat reply in the language the person writes in.
 */
export async function loadLocaleI18n(locale: SupportedLocale): Promise<I18n> {
  return setupI18n({
    locale,
    messages: { [locale]: await _loadMessages(locale) },
  });
}

/**
 * Initialise the shared i18n instance with the default locale. Call this once
 * at app startup before any UI that uses translations is rendered.
 */
export async function initI18n(
  initialLocale: SupportedLocale = DEFAULT_LOCALE,
): Promise<void> {
  await activateLocale(initialLocale);
}

export { i18n };
