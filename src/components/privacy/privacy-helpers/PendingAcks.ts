import { SessionSecret } from "@/components/privacy/privacy-helpers/SessionSecret";

/** Public type for pending ack. */
export type PendingAck = {
  ackToken: string;
  /** SHA-256 hex of the approved text. */
  payloadHash: string;
  /** Wall-clock ms; acks expire after 5 minutes to match the token TTL. */
  expiresAt: number;
};

const QUEUE = new Map<string, PendingAck>();
const ACK_TTL_MS = 5 * 60 * 1000;

function _gc(): void {
  const now = Date.now();
  QUEUE.forEach((ack, hash) => {
    if (now > ack.expiresAt) {
      QUEUE.delete(hash);
    }
  });
}

/** Prepares a single-use lookup without removing the token yet. */
async function _prepareAckForText(
  text: string,
): Promise<() => string | undefined> {
  const hash = await SessionSecret.hashTextPayload(text);
  return () => {
    _gc();
    const entry = QUEUE.get(hash);
    if (!entry) {
      return undefined;
    }
    QUEUE.delete(hash);
    return entry.ackToken;
  };
}

/**
 * Module-scope, single-use queue of consent ack tokens the user has approved
 * but that haven't yet been attached to a backend chat request.
 * `decideIfDataCanCrossBoundary`
 * registers an ack keyed by the SHA-256 hex of the approved payload;
 * `useAvandarChatRuntime` looks up matching acks just before POSTing and
 * attaches them as `body.consentAcks`, deleting each on use. It lives at module
 * scope rather than React state so the ack survives the race between modal
 * close and the follow-up `adapter.run`; stale entries expire via `expiresAt`
 * so an abandoned clarification doesn't leak memory.
 */
export const PendingAcks = {
  /** Registers ack. */
  registerAck: async (options: {
    text: string;
    ackToken: string;
  }): Promise<void> => {
    const payloadHash = await SessionSecret.hashTextPayload(options.text);
    QUEUE.set(payloadHash, {
      ackToken: options.ackToken,
      payloadHash,
      expiresAt: Date.now() + ACK_TTL_MS,
    });
  },

  /**
   * Hashes the text now, returning a synchronous claim to invoke just before
   * dispatch. An abandoned preflight leaves the token in the queue.
   */
  prepareAckForText: _prepareAckForText,

  /** Claims a matching single-use token immediately after hashing its text. */
  consumeAckForText: async (text: string): Promise<string | undefined> => {
    const consume = await _prepareAckForText(text);
    return consume();
  },

  // Wipe all pending acks. Used on logout / workspace switch.
  /** Clears all. */
  clearAll: (): void => {
    QUEUE.clear();
  },
};
