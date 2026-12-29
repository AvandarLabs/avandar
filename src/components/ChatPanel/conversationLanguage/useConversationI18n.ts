import { useThread } from "@assistant-ui/react";
import { useEffect, useState } from "react";
import { getConversationLocaleFromMessages } from "@/components/ChatPanel/conversationLanguage/getConversationLocaleFromMessages/getConversationLocaleFromMessages";
import { loadConversationI18n } from "@/components/ChatPanel/conversationLanguage/loadConversationI18n/loadConversationI18n";
import { i18n } from "@/i18n/i18n";
import type { I18n } from "@lingui/core";

/**
 * The i18n instance for the language the open chat is held in, and the app's
 * own instance until that language has loaded.
 *
 * Use it for a message a button sends in the person's name. The language is
 * ready before the click, so the click can send the message at once.
 */
export function useConversationI18n(): I18n {
  const locale = useThread(({ messages }) => {
    return getConversationLocaleFromMessages({ messages });
  });
  const [conversationI18n, setConversationI18n] = useState(i18n);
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
    [locale],
  );
  return conversationI18n;
}
