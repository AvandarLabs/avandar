import type {
  DataAgentConversation,
  DataAgentTurnOptions,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";

type OwnershipTracker = {
  seq: number;
  byKey: Map<string, number>;
  byWorkspace: Map<string, { seq: number; generation: number }>;
};

const _ownershipByMap = new WeakMap<
  Map<string, DataAgentConversation>,
  OwnershipTracker
>();

function _getTracker(
  conversations: Map<string, DataAgentConversation>,
): OwnershipTracker {
  let tracker = _ownershipByMap.get(conversations);
  if (!tracker) {
    tracker = { seq: 0, byKey: new Map(), byWorkspace: new Map() };
    _ownershipByMap.set(conversations, tracker);
  }
  return tracker;
}

/** Synchronously claims monotonic turn ownership before any awaited setup. */
export function claimConversationTurnOwnership(options: {
  conversations: Map<string, DataAgentConversation>;
  key: string;
  turn: Readonly<DataAgentTurnOptions>;
}): number {
  const tracker = _getTracker(options.conversations);
  tracker.seq += 1;
  tracker.byKey.set(options.key, tracker.seq);
  tracker.byWorkspace.set(options.turn.workspaceId, {
    seq: tracker.seq,
    generation: options.turn.chatGeneration,
  });
  return tracker.seq;
}

/** True while `seq` owns the conversation key and workspace generation. */
export function stillOwnsConversationTurn(options: {
  conversations: Map<string, DataAgentConversation>;
  key: string;
  turn: Readonly<DataAgentTurnOptions>;
  seq: number;
}): boolean {
  const tracker = _getTracker(options.conversations);
  if (tracker.byKey.get(options.key) !== options.seq) {
    return false;
  }
  const ws = tracker.byWorkspace.get(options.turn.workspaceId);
  const newerGen =
    ws !== undefined &&
    ws.generation !== options.turn.chatGeneration &&
    ws.seq > options.seq;
  return (
    !newerGen && !options.turn.abortSignal?.aborted && !options.turn.isStale?.()
  );
}
