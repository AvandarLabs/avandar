import type {
  DataAgentConversation,
  DataAgentTurnOptions,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";

type OwnershipTracker = {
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
    tracker = { byKey: new Map(), byWorkspace: new Map() };
    _ownershipByMap.set(conversations, tracker);
  }
  return tracker;
}

/** One validated ask claim, shared by hosted and offline conversation maps. */
export type TurnOwnershipClaim = { key: string; seq: number };

let _nextClaim = 0;
const _latestByWorkspace = new Map<string, TurnOwnershipClaim>();
const _latestClaimsByKey = new Map<string, TurnOwnershipClaim>();
const _adapterEntriesByKey = new Map<string, number>();
const _activeRevocations = new Map<
  string,
  {
    claim: TurnOwnershipClaim;
    workspaceId: string;
    revoke: () => void;
    settled: Promise<void>;
  }
>();

type ChatTurnIdentity = { workspaceId: string; chatGeneration: number };

function _chatKey(options: ChatTurnIdentity): string {
  return `${options.workspaceId}:${options.chatGeneration}`;
}

/**
 * Records data-adapter entry order for `captureChatTurnSnapshot` without
 * changing ownership, so only an unovertaken invocation may acquire fallback.
 */
export function recordAdapterEntry(options: ChatTurnIdentity): number {
  const key = _chatKey(options);
  const seq = (_adapterEntriesByKey.get(key) ?? 0) + 1;
  _adapterEntriesByKey.set(key, seq);
  return seq;
}

/**
 * Reads the claim baseline for `captureChatTurnSnapshot` to guard a later
 * offline fallback. Looking at a claim never revokes or acquires ownership.
 */
export function peekLatestTurnClaim(options: ChatTurnIdentity): number {
  return _latestClaimsByKey.get(_chatKey(options))?.seq ?? 0;
}

/**
 * Acquires a late offline fallback for `captureChatTurnSnapshot` only while
 * its original adapter entry and ownership baseline remain current.
 */
export function claimOfflineFallbackIfUnchanged(
  options: ChatTurnIdentity & {
    expectedSeq: number;
    expectedEntrySeq: number;
    abortSignal?: AbortSignal;
    isStale?: () => boolean;
  },
): TurnOwnershipClaim | undefined {
  if (
    options.abortSignal?.aborted ||
    options.isStale?.() ||
    peekLatestTurnClaim(options) !== options.expectedSeq ||
    _adapterEntriesByKey.get(_chatKey(options)) !== options.expectedEntrySeq
  ) {
    return undefined;
  }
  return claimTurnAtAdapterEntry(options);
}

/**
 * Claims at the synchronous outer boundary, rejecting invalid callers first.
 */
export function claimTurnAtAdapterEntry(options: {
  workspaceId: string;
  chatGeneration: number;
  abortSignal?: AbortSignal;
  isStale?: () => boolean;
}): TurnOwnershipClaim | undefined {
  if (options.abortSignal?.aborted || options.isStale?.()) {
    return undefined;
  }
  const claim = {
    key: _chatKey(options),
    seq: ++_nextClaim,
  };
  _latestByWorkspace.set(options.workspaceId, claim);
  _latestClaimsByKey.set(claim.key, claim);
  _activeRevocations.forEach((active) => {
    if (
      active.workspaceId === options.workspaceId &&
      active.claim.seq < claim.seq
    ) {
      active.revoke();
    }
  });
  return claim;
}

/**
 * Legacy isolated hosts have no claim; claimed turns must still be the owner.
 */
export function ownsAgentTurnClaim(
  turn: Readonly<Pick<DataAgentTurnOptions, "ownershipClaim" | "workspaceId">>,
): boolean {
  const claim = turn.ownershipClaim;
  const latest = _latestByWorkspace.get(turn.workspaceId);
  return !claim || (latest?.key === claim.key && latest.seq === claim.seq);
}

/** Binds revocation only for the active ask, until its settlement cleanup. */
export function bindTurnClaimRevocation(options: {
  turn: Readonly<DataAgentTurnOptions>;
  revoke: () => void;
  settled: Promise<void>;
}): () => void {
  const claim = options.turn.ownershipClaim;
  if (!claim) {
    return () => {};
  }
  const entry = {
    claim,
    workspaceId: options.turn.workspaceId,
    revoke: options.revoke,
    settled: options.settled,
  };
  _activeRevocations.set(claim.key, entry);
  return () => {
    if (_activeRevocations.get(claim.key) === entry) {
      _activeRevocations.delete(claim.key);
    }
  };
}

/** Awaits the revoked ask even when its successor uses the other agent map. */
export async function waitForSupersededTurnClaims(
  turn: Readonly<DataAgentTurnOptions>,
): Promise<void> {
  const claim = turn.ownershipClaim;
  if (!claim) {
    return;
  }
  const pending = [..._activeRevocations.values()].filter((entry) => {
    return (
      entry.workspaceId === turn.workspaceId && entry.claim.seq < claim.seq
    );
  });
  await Promise.all(
    pending.map((entry) => {
      return entry.settled;
    }),
  );
}

/** Synchronously claims monotonic turn ownership before any awaited setup. */
export function claimConversationTurnOwnership(options: {
  conversations: Map<string, DataAgentConversation>;
  key: string;
  turn: Readonly<DataAgentTurnOptions>;
}): number | undefined {
  const { turn } = options;
  if (turn.abortSignal?.aborted || turn.isStale?.()) {
    return undefined;
  }
  const claim = turn.ownershipClaim ?? claimTurnAtAdapterEntry(turn);
  if (!claim || claim.key !== options.key) {
    return undefined;
  }
  (turn as DataAgentTurnOptions).ownershipClaim = claim;
  if (!ownsAgentTurnClaim(turn)) {
    return undefined;
  }
  const tracker = _getTracker(options.conversations);
  tracker.byKey.set(options.key, claim.seq);
  tracker.byWorkspace.set(options.turn.workspaceId, {
    seq: claim.seq,
    generation: options.turn.chatGeneration,
  });
  return claim.seq;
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
    !newerGen &&
    ownsAgentTurnClaim(options.turn) &&
    !options.turn.abortSignal?.aborted &&
    !options.turn.isStale?.()
  );
}
