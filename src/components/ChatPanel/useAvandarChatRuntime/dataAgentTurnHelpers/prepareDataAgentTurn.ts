import { buildConversationKey } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/conversationKeyHelpers";
import { readDataAgentTurnContext } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/readDataAgentTurnContext";
import { TurnOwnershipTracker } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/TurnOwnershipTracker";
import type { AgentPageInputs } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs/buildAgentTurnInputs";
import type {
  DataAgentConversation,
  DataAgentTurnOptions,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
import type { DataAgentTurnContext } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/readDataAgentTurnContext";
import type { TurnOwnershipClaim } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/TurnOwnershipTracker";

/** A claimed turn's datasets and page, ready for `askConversationDataAgent`. */
export type PreparedDataAgentTurn = DataAgentTurnContext & {
  preclaimed: TurnOwnershipClaim;
};

/**
 * Claims a turn, then reads its datasets and page. The claim comes first, so
 * turns keep the order they were asked in however long each read takes.
 * Returns undefined for a turn that is stale or that a newer one overtook,
 * and rejects with the abort reason for a stopped turn. Called by
 * `runDataAgentTurn` and `runOfflineDataAgentTurn`.
 */
export async function prepareDataAgentTurn(
  options: Readonly<{
    conversations: Map<string, DataAgentConversation>;
    turn: Readonly<DataAgentTurnOptions>;
    page: Readonly<AgentPageInputs> | undefined;
  }>,
): Promise<PreparedDataAgentTurn | undefined> {
  const { conversations, turn, page } = options;
  turn.abortSignal?.throwIfAborted();
  const key = buildConversationKey(turn);
  const seq = TurnOwnershipTracker.claimConversationTurnOwnership({
    conversations,
    key,
    turn,
  });
  if (seq === undefined) {
    return undefined;
  }
  const context = await readDataAgentTurnContext({
    workspaceId: turn.workspaceId,
    userId: turn.currentUser?.id,
    existingDatasets: conversations.get(key)?.datasets,
    page,
    signal: turn.abortSignal,
  });
  return TurnOwnershipTracker.stillOwnsConversationTurn({
    conversations,
    key,
    turn,
    seq,
  })
    ? { ...context, preclaimed: { key, seq } }
    : undefined;
}
