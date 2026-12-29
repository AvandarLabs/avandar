import { SessionSecret } from "@/components/privacy/privacy-helpers/SessionSecret";

/** Public type for pending ack. */
export type PendingAck = {
  ackToken: string;
  /** SHA-256 hex of the approved text. */
  payloadHash: string;
  /** Wall-clock ms; acks expire after 5 minutes to match the token TTL. */
  expiresAt: number;
};

/** Owner and text identifying a queued consent acknowledgement. */
export type PendingAckLookup = {
  workspaceId: string;
  userId: string;
  text: string;
};

type QueuedPendingAck = PendingAck & {
  sequence: number;
};

const QUEUE = new Map<string, QueuedPendingAck[]>();
const ACK_TTL_MS = 5 * 60 * 1000;
let nextSequence = 0;

function _hasOwner(
  options: Readonly<{ workspaceId: string; userId: string }>,
): boolean {
  return options.workspaceId.length > 0 && options.userId.length > 0;
}

function _buildQueueKey(
  options: Readonly<{
    workspaceId: string;
    userId: string;
    payloadHash: string;
  }>,
): string {
  return JSON.stringify([
    options.workspaceId,
    options.userId,
    options.payloadHash,
  ]);
}

function _gc(): void {
  const now = Date.now();
  QUEUE.forEach((entries, key) => {
    const live = entries.filter((ack) => {
      return now <= ack.expiresAt;
    });
    if (live.length === 0) {
      QUEUE.delete(key);
      return;
    }
    if (live.length !== entries.length) {
      QUEUE.set(key, live);
    }
  });
}

function _findMatchingEntry(
  options: Readonly<{
    entries: readonly QueuedPendingAck[] | undefined;
    ackToken: string | undefined;
    maxSequence: number;
  }>,
): QueuedPendingAck | undefined {
  const { entries, ackToken, maxSequence } = options;
  if (!entries) {
    return undefined;
  }
  if (ackToken !== undefined) {
    return entries.findLast((entry) => {
      return entry.ackToken === ackToken;
    });
  }
  return entries.findLast((entry) => {
    return entry.sequence <= maxSequence;
  });
}

function _removeEntry(
  options: Readonly<{ key: string; target: QueuedPendingAck }>,
): boolean {
  const { key, target } = options;
  const entries = QUEUE.get(key);
  if (!entries || !entries.includes(target)) {
    return false;
  }
  const remaining = entries.filter((entry) => {
    return entry !== target;
  });
  if (remaining.length === 0) {
    QUEUE.delete(key);
  } else {
    QUEUE.set(key, remaining);
  }
  return true;
}

async function _prepareAckForText(
  options: Readonly<PendingAckLookup & { ackToken?: string }>,
): Promise<() => string | undefined> {
  if (!_hasOwner(options)) {
    return () => {
      return undefined;
    };
  }
  const maxSequence = nextSequence;
  const payloadHash = await SessionSecret.hashTextPayload(options.text);
  _gc();
  const key = _buildQueueKey({
    workspaceId: options.workspaceId,
    userId: options.userId,
    payloadHash,
  });
  const target = _findMatchingEntry({
    entries: QUEUE.get(key),
    ackToken: options.ackToken,
    maxSequence,
  });
  return () => {
    _gc();
    if (!target || !_removeEntry({ key, target })) {
      return undefined;
    }
    return target.ackToken;
  };
}

/**
 * Module-scope, single-use queue of consent ack tokens the user has approved
 * but that have not yet been attached to a backend request, scoped by
 * workspace, user, and SHA-256 payload hash. Prepared claims bind to the
 * caller's specific token or the newest entry present when prepared, so a
 * concurrent same-text turn cannot claim a later approval. Entries expire via
 * `expiresAt` to match the token TTL.
 */
export const PendingAcks = {
  /** Registers an approved ack token under its owning workspace and user. */
  registerAck: async (
    options: Readonly<PendingAckLookup & { ackToken: string }>,
  ): Promise<void> => {
    if (!_hasOwner(options)) {
      return;
    }
    const payloadHash = await SessionSecret.hashTextPayload(options.text);
    _gc();
    const key = _buildQueueKey({
      workspaceId: options.workspaceId,
      userId: options.userId,
      payloadHash,
    });
    nextSequence += 1;
    const entry: QueuedPendingAck = {
      ackToken: options.ackToken,
      payloadHash,
      expiresAt: Date.now() + ACK_TTL_MS,
      sequence: nextSequence,
    };
    const existing = QUEUE.get(key) ?? [];
    QUEUE.set(key, [...existing, entry]);
  },

  /**
   * Hashes the text now and binds a single-use claim to invoke just before
   * dispatch. An abandoned preflight leaves the token in the queue.
   */
  prepareAckForText: _prepareAckForText,

  /** Claims a matching single-use token immediately after hashing its text. */
  consumeAckForText: async (
    options: Readonly<PendingAckLookup & { ackToken?: string }>,
  ): Promise<string | undefined> => {
    const consume = await _prepareAckForText(options);
    return consume();
  },

  /** Wipes all pending acks, for example on logout or workspace switch. */
  clearAll: (): void => {
    QUEUE.clear();
  },
};
