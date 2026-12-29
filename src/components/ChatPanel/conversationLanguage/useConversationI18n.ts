import { useThread } from "@assistant-ui/react";
import { useLingui } from "@lingui/react";
import { useEffect, useState } from "react";
import { getConversationLocaleFromMessages } from "@/components/ChatPanel/conversationLanguage/getConversationLocaleFromMessages/getConversationLocaleFromMessages";
import { loadConversationI18n } from "@/components/ChatPanel/conversationLanguage/loadConversationI18n/loadConversationI18n";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import type { SupportedLocale } from "@/i18n/locales";
import type { I18n } from "@lingui/core";

type LoadedConversationI18n = Readonly<{
  i18n: I18n;
  requestedLocale: SupportedLocale;
  appLocale: string;
}>;

/**
 * The i18n instance for the open chat's language, paired with whether its
 * catalog is still loading. Callers disable or defer conversation-language
 * actions while `isPending` is true so a click never sends the wrong language.
 *
 * Use it for a message a button sends in the person's name.
 */
export function useConversationI18n(): Readonly<{
  i18n: I18n;
  isPending: boolean;
}> {
  const { i18n: appI18n } = useLingui();
  const appLocale = appI18n.locale || DEFAULT_LOCALE;
  const locale = useThread(({ messages }) => {
    return getConversationLocaleFromMessages({ messages });
  });
  const [loaded, setLoaded] = useState<LoadedConversationI18n | undefined>(
    undefined,
  );

  useEffect(
    function loadConversationLanguage() {
      if (locale === undefined || locale === appLocale) {
        return undefined;
      }
      let isCurrent = true;
      void loadConversationI18n(locale).then((loadedI18n) => {
        if (isCurrent) {
          setLoaded({
            i18n: loadedI18n,
            requestedLocale: locale,
            appLocale,
          });
        }
      });
      return () => {
        isCurrent = false;
      };
    },
    [locale, appLocale],
  );

  if (locale === undefined || locale === appLocale) {
    return { i18n: appI18n, isPending: false };
  }
  if (
    loaded !== undefined &&
    loaded.requestedLocale === locale &&
    loaded.appLocale === appLocale
  ) {
    return { i18n: loaded.i18n, isPending: false };
  }
  return { i18n: appI18n, isPending: true };
}
