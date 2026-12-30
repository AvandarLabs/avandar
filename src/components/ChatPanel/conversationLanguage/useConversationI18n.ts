import { useThread } from "@assistant-ui/react";
import { useLingui } from "@lingui/react";
import { useEffect, useMemo, useState } from "react";
import { getConversationLocaleFromMessages } from "@/components/ChatPanel/conversationLanguage/getConversationLocaleFromMessages/getConversationLocaleFromMessages";
import { loadConversationI18n } from "@/components/ChatPanel/conversationLanguage/loadConversationI18n/loadConversationI18n";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import type { SupportedLocale } from "@/i18n/locales";
import type { I18n } from "@lingui/core";

type ConversationLocaleRequest = Readonly<{
  locale: SupportedLocale;
  appLocale: string;
}>;

type LoadedConversationI18n = Readonly<{
  request: ConversationLocaleRequest;
  i18n: I18n;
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
  const request = useMemo<ConversationLocaleRequest | undefined>(() => {
    return locale === undefined || locale === appLocale
      ? undefined
      : { locale, appLocale };
  }, [locale, appLocale]);
  const [loaded, setLoaded] = useState<LoadedConversationI18n | undefined>(
    undefined,
  );

  useEffect(
    function loadConversationLanguage() {
      if (!request) {
        return undefined;
      }
      let isCurrent = true;
      void loadConversationI18n(request.locale).then((loadedI18n) => {
        if (isCurrent) {
          setLoaded({ request, i18n: loadedI18n });
        }
      });
      return () => {
        isCurrent = false;
      };
    },
    [request],
  );

  if (!request) {
    return { i18n: appI18n, isPending: false };
  }
  if (loaded?.request === request) {
    return { i18n: loaded.i18n, isPending: false };
  }
  return { i18n: appI18n, isPending: true };
}
