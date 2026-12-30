import { useThread } from "@assistant-ui/react";
import { useLingui } from "@lingui/react";
import { useEffect, useState } from "react";
import { getConversationLocaleFromMessages } from "@/components/ChatPanel/conversationLanguage/getConversationLocaleFromMessages/getConversationLocaleFromMessages";
import { loadConversationI18n } from "@/components/ChatPanel/conversationLanguage/loadConversationI18n/loadConversationI18n";
import type { I18n } from "@lingui/core";

/**
 * The i18n instance for the language the open chat is held in, and the app's
 * own instance initially, retaining the previous one during later loads.
 *
 * Use it for a message a button sends in the person's name. The language is
 * the last loaded one until the new catalog is ready.
 */
export function useConversationI18n(): I18n {
  const { i18n: appI18n } = useLingui();
  const locale = useThread(({ messages }) => {
    return getConversationLocaleFromMessages({ messages });
  });
  const [conversationI18n, setConversationI18n] = useState(appI18n);
  useEffect(
    function loadConversationLanguage() {
      let isCurrent = true;
      void loadConversationI18n(locale).then((loadedI18n) => {
        if (isCurrent) {
          setConversationI18n(loadedI18n);
        }
      });
      return () => {
        isCurrent = false;
      };
    },
    [locale, appI18n.locale],
  );
  return conversationI18n;
}
