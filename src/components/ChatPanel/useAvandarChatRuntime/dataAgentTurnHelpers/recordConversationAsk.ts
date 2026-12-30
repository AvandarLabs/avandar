import { abortCurrentTurn } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/abortCurrentTurn";
import { createAgentAskRecord } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/getAgentTurnKindHelpers/getAgentTurnKindHelpers";
import { isTurnKept } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/isTurnKept";
import { TurnOwnershipTracker } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/TurnOwnershipTracker";
import type {
  DataAgentConversation,
  DataAgentTurnOptions,
  RecordConversationAskOptions,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";

function _isAbortError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    error.name === "AbortError"
  );
}

function _toStoppedAskError(turn: Readonly<DataAgentTurnOptions>): unknown {
  if (turn.abortSignal?.aborted && turn.abortSignal.reason !== undefined) {
    return turn.abortSignal.reason;
  }
  return new DOMException("The run was stopped.", "AbortError");
}

/**
 * Gives the turn's ask its own cancellation. It aborts when the turn is
 * stopped, and when a newer turn claims the workspace. `release` runs once
 * the ask settles, and lets a newer turn that was waiting for it go on.
 */
function _bindAskCancellation(options: {
  conversation: DataAgentConversation;
  turn: DataAgentTurnOptions;
}): { signal: AbortSignal; release: () => void } {
  const { conversation, turn } = options;
  const controller = new AbortController();
  const { promise: settled, resolve: settle } = Promise.withResolvers<void>();
  conversation.activeAskController = controller;
  turn.turnCancelSignal = controller.signal;
  const onAbort = (): void => {
    abortCurrentTurn({ conversation, reason: turn.abortSignal?.reason });
  };
  turn.abortSignal?.addEventListener("abort", onAbort, { once: true });
  const unbindClaim = TurnOwnershipTracker.bindTurnClaimRevocation({
    turn,
    settled,
    revoke: () => {
      abortCurrentTurn({ conversation });
    },
  });
  return {
    signal: controller.signal,
    release: () => {
      unbindClaim();
      settle();
      turn.abortSignal?.removeEventListener("abort", onAbort);
      if (conversation.activeAskController === controller) {
        conversation.activeAskController = undefined;
      }
    },
  };
}

function _countTranscriptMessages(conversation: DataAgentConversation): number {
  return conversation.dataAgent.agent.state.messages.length;
}

/**
 * Records an ask the agent took. An ask that was stopped before then leaves
 * the last record, and the recap still owed, as they were.
 */
function _recordLastAsk(
  options: Readonly<{
    conversation: DataAgentConversation;
    turn: Readonly<DataAgentTurnOptions>;
    isKept: boolean;
    previousLength: number;
  }>,
): void {
  const { conversation, turn, isKept, previousLength } = options;
  const reachedAgent = _countTranscriptMessages(conversation) > previousLength;
  if ((isKept || reachedAgent) && conversation.turnRef.current === turn) {
    conversation.lastAsk = createAgentAskRecord({
      apiMessages: turn.apiMessages,
      isKept,
    });
    conversation.hasCommittedInitialRecap = true;
    conversation.initialRecapPrefix = undefined;
  }
}

/**
 * Returns a conversation's reply and whether it belongs to a kept turn.
 * Used by `askConversationDataAgent` to await a settled ask and discard
 * results and failures from stopped, stale, or overtaken turns.
 */
export async function recordConversationAsk<Reply>(
  options: Readonly<RecordConversationAskOptions<Reply>>,
): Promise<{ reply: Reply; isKept: boolean }> {
  const { conversation, turn } = options;
  const previousLength = _countTranscriptMessages(conversation);
  const cancellation = _bindAskCancellation({ conversation, turn });
  // Publish the ask before awaiting it so successors wait through recording.
  const ask = options.ask(cancellation.signal).then(
    (reply) => {
      const kept = isTurnKept({ conversation, turn });
      _recordLastAsk({ conversation, turn, isKept: kept, previousLength });
      (kept ? options.onKept : options.onDiscarded)?.();
      return { reply, isKept: kept };
    },
    (error: unknown) => {
      _recordLastAsk({ conversation, turn, isKept: false, previousLength });
      options.onDiscarded?.();
      if (!isTurnKept({ conversation, turn }) && !_isAbortError(error)) {
        throw _toStoppedAskError(turn);
      }
      throw error;
    },
  );
  conversation.activeAsk = ask;
  try {
    return await ask;
  } finally {
    cancellation.release();
    if (conversation.activeAsk === ask) {
      conversation.activeAsk = undefined;
    }
  }
}
