import type { DataAgentConversation } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";

/**
 * Stops a conversation's run and marks the turn it answers as stopped, so
 * nothing about its reply is kept. Use it when the turn is canceled, a newer
 * turn takes over, or the conversation is dropped.
 */
export function abortCurrentTurn(
  options: Readonly<{ conversation: DataAgentConversation; reason?: unknown }>,
): void {
  const { conversation, reason } = options;
  conversation.lastShownQuery = undefined;
  conversation.stoppedTurn = conversation.turnRef.current;
  if (conversation.activeAskController) {
    conversation.activeAskController.abort(reason);
  } else {
    conversation.dataAgent.agent.abort();
  }
}
