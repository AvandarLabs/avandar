import { useLingui } from "@lingui/react/macro";
import { makeChatReplyCopyFromI18n } from "@/components/ChatPanel/useAvandarChatRuntime/makeChatReplyCopyFromI18n";
import type { ChatRuntimeCopy } from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";

/**
 * Locale and translated placeholder titles passed from `useAvandarChatRuntime`
 * when requesting generated chat session titles.
 */
export type TitleRequestCopy = {
  locale: string;
  placeholders: {
    data: string;
    "case-design": string;
  };
};

/**
 * Builds localized runtime and session-title copy for the chat runtime, all
 * of it in the app's language. `loadConversationCopy` swaps the assistant's
 * sentences when the conversation is in another one.
 */
export function useChatRuntimeCopy(): {
  copy: ChatRuntimeCopy;
  titleRequestCopy: TitleRequestCopy;
} {
  const { i18n, t } = useLingui();
  const titleRequestCopy: TitleRequestCopy = {
    locale: i18n.locale,
    placeholders: {
      data: t`New chat`,
      "case-design": t`New case type`,
    },
  };
  const copy: ChatRuntimeCopy = {
    ...makeChatReplyCopyFromI18n(i18n),
    fallbackTitle: t`Chat request failed`,
    fallbackMessage: t`The online assistant is unreachable. Answer this message with the offline models on this computer instead?`,
    fallbackAction: t`Answer offline`,
    replying: t`Replying…`,
    understandingQuestion: t`Understanding your question…`,
    writingQuery: t`Writing query…`,
    generatingSql: t`Generating SQL…`,
    repairingQuery: t`Repairing query…`,
    fixingQuery: t`Fixing query…`,
  };
  return { copy, titleRequestCopy };
}
