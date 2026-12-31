import type { DataAgentConversation } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";

/** Recap and initial-reference guards stay aligned until the prompt commits. */
export function needsInitialRecap(
  options: Readonly<{
    conversation: Pick<DataAgentConversation, "hasCommittedInitialRecap">;
    isNew?: boolean;
  }>,
): boolean {
  return (
    options.isNew === true || !options.conversation.hasCommittedInitialRecap
  );
}
