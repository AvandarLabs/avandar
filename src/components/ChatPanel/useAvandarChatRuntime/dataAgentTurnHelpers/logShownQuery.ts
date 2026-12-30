import { ChatAnalyticsPayloads } from "@/components/ChatPanel/useAvandarChatRuntime/ChatAnalyticsPayloads/ChatAnalyticsPayloads";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import type {
  DataAgentConversation,
  DataAgentTurnOptions,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";

/**
 * Logs `chat.sql_generated` once for a kept answer that displayed a query.
 * Called by `askConversationDataAgent` when it keeps a reply.
 */
export function logShownQuery(
  options: Readonly<{
    conversation: DataAgentConversation;
    turn: Readonly<DataAgentTurnOptions>;
  }>,
): void {
  const { conversation, turn } = options;
  const shownQuery = conversation.lastShownQuery;
  if (shownQuery === undefined) {
    return;
  }
  void AnalyticsClient.logEvent({
    event: "chat.sql_generated",
    workspaceId: turn.workspaceId,
    app: shownQuery.app,
    payload: ChatAnalyticsPayloads.fromSql(shownQuery.sql),
  });
}
