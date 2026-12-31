import { prop } from "@avandar/utils";
import { buildConversationKey } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/conversationKeyHelpers";
import type { ChatTurnIdentity } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/conversationKeyHelpers";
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

/**
 * A chat turn's claim to be the newest turn in its workspace, across hosted and
 * offline conversations. The turn carries it so later steps can drop work once
 * a newer turn takes over.
 */
export type TurnOwnershipClaim = { key: string; seq: number };

let _lastClaimSequence = 0;
const _latestByWorkspace = new Map<string, TurnOwnershipClaim>();
const _latestClaimsByEntry = new Map<string, TurnOwnershipClaim>();
const _adapterEntryCounts = new Map<string, number>();
const _activeRevocations = new Map<
  string,
  {
    claim: TurnOwnershipClaim;
    workspaceId: string;
    revoke: () => void;
    settled: Promise<void>;
  }
>();

/**
 * Names the chat a turn entered, whatever session it was saved to. A new
 * chat gets its session only once its first turn runs, and a later turn must
 * still be seen as entering after that one.
 */
function _buildEntryKey(
  options: Readonly<Pick<ChatTurnIdentity, "workspaceId" | "chatGeneration">>,
): string {
  return JSON.stringify([options.workspaceId, options.chatGeneration]);
}

function _recordAdapterEntry(options: Readonly<ChatTurnIdentity>): number {
  const key = _buildEntryKey(options);
  const seq = (_adapterEntryCounts.get(key) ?? 0) + 1;
  _adapterEntryCounts.set(key, seq);
  return seq;
}

function _peekLatestTurnClaim(options: Readonly<ChatTurnIdentity>): number {
  return _latestClaimsByEntry.get(_buildEntryKey(options))?.seq ?? 0;
}

function _claimOfflineFallbackIfUnchanged(
  options: Readonly<
    ChatTurnIdentity & {
      expectedSeq: number;
      expectedEntrySeq: number;
      abortSignal?: AbortSignal;
      isStale?: () => boolean;
    }
  >,
): TurnOwnershipClaim | undefined {
  if (
    options.abortSignal?.aborted ||
    options.isStale?.() ||
    _peekLatestTurnClaim(options) !== options.expectedSeq ||
    _adapterEntryCounts.get(_buildEntryKey(options)) !==
      options.expectedEntrySeq
  ) {
    return undefined;
  }
  return _claimTurnAtAdapterEntry(options);
}

function _claimTurnAtAdapterEntry(
  options: Readonly<
    ChatTurnIdentity & {
      abortSignal?: AbortSignal;
      isStale?: () => boolean;
    }
  >,
): TurnOwnershipClaim | undefined {
  if (options.abortSignal?.aborted || options.isStale?.()) {
    return undefined;
  }
  const claim = {
    key: buildConversationKey(options),
    seq: ++_lastClaimSequence,
  };
  _latestByWorkspace.set(options.workspaceId, claim);
  _latestClaimsByEntry.set(_buildEntryKey(options), claim);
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

function _ownsAgentTurnClaim(
  turn: Readonly<Pick<DataAgentTurnOptions, "ownershipClaim" | "workspaceId">>,
): boolean {
  const claim = turn.ownershipClaim;
  const latest = _latestByWorkspace.get(turn.workspaceId);
  return !claim || (latest?.key === claim.key && latest.seq === claim.seq);
}

function _bindTurnClaimRevocation(
  options: Readonly<{
    turn: Readonly<DataAgentTurnOptions>;
    revoke: () => void;
    settled: Promise<void>;
  }>,
): () => void {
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

function _waitForSupersededTurnClaims(
  turn: Readonly<DataAgentTurnOptions>,
): Promise<unknown> | undefined {
  const claim = turn.ownershipClaim;
  if (!claim) {
    return undefined;
  }
  const pending = [..._activeRevocations.values()].filter((entry) => {
    return (
      entry.workspaceId === turn.workspaceId && entry.claim.seq < claim.seq
    );
  });
  return pending.length === 0
    ? undefined
    : Promise.all(pending.map(prop("settled")));
}

function _claimConversationTurnOwnership(options: {
  conversations: Map<string, DataAgentConversation>;
  key: string;
  turn: DataAgentTurnOptions;
}): number | undefined {
  const { turn } = options;
  if (turn.abortSignal?.aborted || turn.isStale?.()) {
    return undefined;
  }
  const claim = turn.ownershipClaim ?? _claimTurnAtAdapterEntry(turn);
  if (!claim || claim.key !== options.key) {
    return undefined;
  }
  turn.ownershipClaim = claim;
  if (!_ownsAgentTurnClaim(turn)) {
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

function _stillOwnsConversationTurn(
  options: Readonly<{
    conversations: Map<string, DataAgentConversation>;
    key: string;
    turn: Readonly<DataAgentTurnOptions>;
    seq: number;
  }>,
): boolean {
  const tracker = _getTracker(options.conversations);
  if (tracker.byKey.get(options.key) !== options.seq) {
    return false;
  }
  const workspaceClaim = tracker.byWorkspace.get(options.turn.workspaceId);
  const hasNewerGeneration =
    workspaceClaim !== undefined &&
    workspaceClaim.generation !== options.turn.chatGeneration &&
    workspaceClaim.seq > options.seq;
  return (
    !hasNewerGeneration &&
    _ownsAgentTurnClaim(options.turn) &&
    !options.turn.abortSignal?.aborted &&
    !options.turn.isStale?.()
  );
}

/**
 * Decides which chat turn is the newest in a workspace, across hosted and
 * offline conversations. The chat adapter and the turn runners claim a turn
 * here, check later that it still owns the workspace, and stop the work of
 * turns that were overtaken. State lives in memory for this browser session.
 */
export const TurnOwnershipTracker = {
  /**
   * Records data-adapter entry order for `captureChatTurnSnapshot` without
   * changing ownership, so only an unovertaken invocation may acquire fallback.
   */
  recordAdapterEntry: _recordAdapterEntry,

  /**
   * Reads the claim baseline for `captureChatTurnSnapshot` to guard a later
   * offline fallback. Looking at a claim never revokes or acquires ownership.
   */
  peekLatestTurnClaim: _peekLatestTurnClaim,

  /**
   * Acquires a late offline fallback for `captureChatTurnSnapshot` only while
   * its original adapter entry and ownership baseline remain current.
   */
  claimOfflineFallbackIfUnchanged: _claimOfflineFallbackIfUnchanged,

  /**
   * Makes this turn the newest in its workspace and revokes older asks, so an
   * overtaken turn stops. Returns the claim, or undefined when the turn is
   * already aborted or stale.
   *
   * Called by `captureChatTurnSnapshot` when a turn enters the chat adapter,
   * and by `claimOfflineFallbackIfUnchanged` and
   * `claimConversationTurnOwnership` when a turn still has no claim.
   */
  claimTurnAtAdapterEntry: _claimTurnAtAdapterEntry,

  /**
   * True while the turn is still the newest in its workspace, or when it runs
   * without a claim. Check it before acting on a turn's work, for example
   * before keeping its reply or editing a dashboard.
   */
  ownsAgentTurnClaim: _ownsAgentTurnClaim,

  /** Binds revocation only for the active ask, until its settlement cleanup. */
  bindTurnClaimRevocation: _bindTurnClaimRevocation,

  /**
   * Awaits the revoked ask even when its successor uses the other agent map.
   * Returns undefined when no older ask is still running, so the turn can
   * start its own ask at once.
   */
  waitForSupersededTurnClaims: _waitForSupersededTurnClaims,

  /** Synchronously claims monotonic turn ownership before any awaited setup. */
  claimConversationTurnOwnership: _claimConversationTurnOwnership,

  /** True while `seq` owns the conversation key and workspace generation. */
  stillOwnsConversationTurn: _stillOwnsConversationTurn,
};
