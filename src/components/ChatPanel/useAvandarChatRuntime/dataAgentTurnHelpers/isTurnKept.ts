import { TurnOwnershipTracker } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/TurnOwnershipTracker";
import type {
  DataAgentConversation,
  DataAgentTurnOptions,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";

/** True when a turn's reply, card acknowledgements, and analytics are kept. */
export function isTurnKept(
  options: Readonly<{
    conversation: DataAgentConversation;
    turn: Readonly<DataAgentTurnOptions>;
  }>,
): boolean {
  const { conversation, turn } = options;
  return (
    TurnOwnershipTracker.ownsAgentTurnClaim(turn) &&
    !turn.turnCancelSignal?.aborted &&
    !turn.isStale?.() &&
    !turn.abortSignal?.aborted &&
    conversation.stoppedTurn !== turn &&
    conversation.turnRef.current === turn
  );
}
