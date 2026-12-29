import { getConversationLocaleFromMessages } from "@/components/ChatPanel/conversationLanguage/getConversationLocaleFromMessages/getConversationLocaleFromMessages";
import { loadConversationI18n } from "@/components/ChatPanel/conversationLanguage/loadConversationI18n/loadConversationI18n";
import { makeChatReplyCopyFromI18n } from "@/components/ChatPanel/useAvandarChatRuntime/makeChatReplyCopyFromI18n";
import { i18n } from "@/i18n/i18n";
import type { ConversationLanguageSource } from "@/components/ChatPanel/conversationLanguage/getConversationLocaleFromMessages/getConversationLocaleFromMessages";
import type { ChatRuntimeCopy } from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";

/**
 * Loads the chat copy for one reply: the app's copy, with the assistant's
 * sentences in the conversation's language when the two differ. The progress
 * labels and the offline fallback dialog stay in the app's language.
 *
 * Called by `createChatModelAdapter` when a turn starts and by
 * `loadLocalizedReply` once the model's own words are known.
 */
export async function loadConversationCopy(
  options: ConversationLanguageSource & Readonly<{ appCopy: ChatRuntimeCopy }>,
): Promise<ChatRuntimeCopy> {
  const { appCopy, ...source } = options;
  const conversationI18n = await loadConversationI18n(
    getConversationLocaleFromMessages(source),
  );
  return conversationI18n === i18n
    ? appCopy
    : { ...appCopy, ...makeChatReplyCopyFromI18n(conversationI18n) };
}
