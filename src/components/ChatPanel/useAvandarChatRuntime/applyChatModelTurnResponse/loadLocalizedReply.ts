import { match, P } from "ts-pattern";
import { isSqlAnnouncement } from "@/components/ChatPanel/applyChatTurnResponse/isSqlAnnouncement";
import { stripSqlFences } from "@/components/ChatPanel/applyChatTurnResponse/stripSqlFences";
import { loadConversationCopy } from "@/components/ChatPanel/useAvandarChatRuntime/loadConversationCopy/loadConversationCopy";
import type { ChatClientMessage } from "$/models/chat/ChatClientMessage/ChatClientMessage";
import type { ChatResponse } from "$/models/chat/ChatResponse/ChatResponse";
import type { ChatRuntimeCopy } from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";

/** A reply and the copy to finish it with, both in one language. */
type LocalizedReply = {
  copy: ChatRuntimeCopy;
  response: ChatResponse.T;
};

/**
 * Gives `loadLocalizedReply` the translated text for known fixed replies and
 * the server's original text otherwise.
 */
function _getReplyText({ response, copy }: Readonly<LocalizedReply>): string {
  return match(response)
    .with({ fixedReply: "query_not_generated" }, () => {
      return copy.queryNotGenerated;
    })
    .with({ fixedReply: "case_types_not_created" }, () => {
      return copy.caseTypesNotCreated;
    })
    .with(
      { fixedReply: "case_type_draft_ready", proposedCaseType: P.nonNullable },
      ({ proposedCaseType }) => {
        return copy.formatCaseTypeDraftReady(proposedCaseType.name);
      },
    )
    .with({ fixedReply: "map_not_added" }, () => {
      return copy.mapNotAdded;
    })
    .otherwise(() => {
      return response.assistantText;
    });
}

/**
 * Loads the copy that finishes a model's reply in the conversation's
 * language, and puts any fixed sentence of the server in that language too.
 * The model's own words decide the language when it wrote any.
 *
 * Called by `applyChatModelTurnResponse` before it applies the reply.
 */
export async function loadLocalizedReply(
  options: Readonly<{
    response: ChatResponse.T;
    messages: readonly ChatClientMessage.T[];
    appCopy: ChatRuntimeCopy;
  }>,
): Promise<LocalizedReply> {
  const { response } = options;
  const isModelText =
    !response.fixedReply &&
    !isSqlAnnouncement(stripSqlFences(response.assistantText));
  const copy = await loadConversationCopy({
    appCopy: options.appCopy,
    messages: options.messages,
    replyText: isModelText ? response.assistantText : undefined,
  });
  return {
    copy,
    response: {
      ...response,
      assistantText: _getReplyText({ response, copy }),
    },
  };
}
