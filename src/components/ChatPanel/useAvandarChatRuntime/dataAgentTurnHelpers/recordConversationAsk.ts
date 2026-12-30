import { createAbortError } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/createAbortError";
import { createAgentAskRecord } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/getAgentTurnKind/getAgentTurnKind";
import { isTurnKept } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/isTurnKept";
import { TurnOwnershipTracker } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/TurnOwnershipTracker";
import type {
  DataAgentConversation,
  DataAgentTurnOptions,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";

function _bindTurnAbortController(options: {
  conversation: DataAgentConversation;
  turn: DataAgentTurnOptions;
}): { controller: AbortController; cleanup: () => void } {
  const { conversation, turn } = options;
  const controller = new AbortController();
  let settle!: () => void;
  const settled = new Promise<void>((resolve) => {
    settle = resolve;
  });
  conversation.activeTurnController = controller;
  turn.turnCancelSignal = controller.signal;
  const onAbort = (): void => {
    controller.abort();
    if (conversation.turnRef.current === turn) {
      conversation.lastShownQuery = undefined;
      conversation.stoppedTurn = turn;
      conversation.dataAgent.agent.abort();
    }
  };
  const unbindClaim = TurnOwnershipTracker.bindTurnClaimRevocation({
    turn,
    settled,
    revoke: () => {
      conversation.lastShownQuery = undefined;
      conversation.stoppedTurn = turn;
      controller.abort();
      conversation.dataAgent.agent.abort();
    },
  });
  turn.abortSignal?.addEventListener("abort", onAbort, { once: true });
  return {
    controller,
    cleanup: () => {
      unbindClaim();
      settle();
      turn.abortSignal?.removeEventListener("abort", onAbort);
      if (conversation.activeTurnController === controller) {
        conversation.activeTurnController = undefined;
      }
    },
  };
}

function _recordAskResult(options: {
  conversation: DataAgentConversation;
  turn: Readonly<DataAgentTurnOptions>;
  isKept: boolean;
}): void {
  const { conversation, turn, isKept } = options;
  if (conversation.turnRef.current === turn) {
    conversation.lastAsk = createAgentAskRecord({
      apiMessages: turn.apiMessages,
      isKept,
    });
  }
}

type CommitRetainedRecapOptions = {
  conversation: DataAgentConversation;
  turn: Readonly<DataAgentTurnOptions>;
  completed: boolean;
  initialLength: number;
  signal: AbortSignal;
};

function _commitRetainedRecap(options: CommitRetainedRecapOptions): void {
  const { conversation, turn, completed, initialLength, signal } = options;
  const promptRemains =
    completed ||
    conversation.dataAgent.agent.state.messages.length > initialLength;
  if (
    !signal.aborted &&
    promptRemains &&
    conversation.turnRef.current === turn
  ) {
    conversation.hasCommittedInitialRecap = true;
    conversation.initialRecapPrefix = undefined;
  }
}

type RecordConversationAskOptions<Reply> = {
  conversation: DataAgentConversation;
  turn: Readonly<DataAgentTurnOptions>;
  ask: (signal: AbortSignal) => Promise<Reply>;
};

function _createAskRecorder(
  options: Pick<RecordConversationAskOptions<unknown>, "conversation" | "turn">,
): (isKept: boolean) => void {
  const record = (isKept: boolean): void => {
    _recordAskResult({ ...options, isKept });
  };
  if (options.turn.abortSignal?.aborted) {
    record(false);
    throw createAbortError();
  }
  return record;
}

/** Runs `ask` and records whether the reply was kept on the conversation. */
export async function recordConversationAsk<Reply>(
  options: Readonly<RecordConversationAskOptions<Reply>>,
): Promise<Reply> {
  const { conversation, turn } = options;
  const record = _createAskRecorder(options);
  const bound = _bindTurnAbortController({ conversation, turn });
  const initialLength = conversation.dataAgent.agent.state.messages.length;
  let completed = false;
  try {
    const reply = await options.ask(bound.controller.signal);
    completed = true;
    if (turn.abortSignal?.aborted) {
      record(false);
      throw createAbortError();
    }
    record(isTurnKept({ conversation, turn }));
    return reply;
  } catch (error) {
    record(false);
    throw error;
  } finally {
    _commitRetainedRecap({
      conversation,
      turn,
      completed,
      initialLength,
      signal: bound.controller.signal,
    });
    bound.cleanup();
  }
}
