import { getConversationLocaleFromMessages } from "@/components/ChatPanel/conversationLanguage/getConversationLocaleFromMessages/getConversationLocaleFromMessages";
import { i18n } from "@/i18n/i18n";
import { DEFAULT_LOCALE, isSupportedLocale, LOCALE_META } from "@/i18n/locales";
import type { ConversationLanguageSource } from "@/components/ChatPanel/conversationLanguage/getConversationLocaleFromMessages/getConversationLocaleFromMessages";

const COPY_NAMES_EXACTLY =
  "Keep dataset names, column names, stored values and SQL exactly as they are.";

/**
 * Gets the prompt sentence that tells an offline model which language to
 * write in. Undefined when the model should write English, which it does
 * unasked: small models follow a shorter prompt better.
 *
 * Read by `makeDataAgentAskOptionsFromTurn` for the offline agent and by
 * `runLocalChatTurn` for the offline pipeline.
 */
export function getOfflineLanguageInstructionFromMessages(
  messages: ConversationLanguageSource["messages"],
): string | undefined {
  const locale = getConversationLocaleFromMessages({ messages });
  if (locale !== undefined) {
    return locale === "en"
      ? undefined
      : `Write every reply, question, option and summary in ${LOCALE_META[locale].englishName}. ${COPY_NAMES_EXACTLY}`;
  }
  const appLocale = isSupportedLocale(i18n.locale)
    ? i18n.locale
    : DEFAULT_LOCALE;
  return appLocale === "en"
    ? undefined
    : `Write every reply, question, option and summary in the language of the user's question, or in ${LOCALE_META[appLocale].englishName} if that is unclear. ${COPY_NAMES_EXACTLY}`;
}
