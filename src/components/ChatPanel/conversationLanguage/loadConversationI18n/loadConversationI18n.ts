import { i18n, loadLocaleI18n } from "@/i18n/i18n";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { Logger } from "@/utils/Logger";
import type { SupportedLocale } from "@/i18n/locales";
import type { I18n } from "@lingui/core";

/**
 * Loads the i18n instance for a conversation held in `locale`, as
 * `getConversationLocaleFromMessages` returns it. Returns the app's own
 * instance when the languages match, when the conversation's language is
 * unclear, and when its translations cannot be loaded.
 *
 * Use it for a sentence that is said in the chat, by the assistant or in the
 * person's name, rather than shown around it.
 */
export async function loadConversationI18n(
  locale: SupportedLocale | undefined,
): Promise<I18n> {
  if (locale === undefined || locale === (i18n.locale || DEFAULT_LOCALE)) {
    return i18n;
  }
  try {
    return await loadLocaleI18n(locale);
  } catch (error) {
    Logger.error(error, {
      devMsg: `Could not load the ${locale} translations for a chat.`,
    });
    return i18n;
  }
}
