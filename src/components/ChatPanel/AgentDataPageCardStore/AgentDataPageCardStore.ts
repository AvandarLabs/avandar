import { useMemo, useSyncExternalStore } from "react";
import {
  OLD_PAGE_CARDS_KEY,
  translateStoredNames,
} from "$/models/DataPage/translateStoredNames/translateStoredNames";

/** The workspace, user, and session a data page card belongs to. */
export type AgentDataPageCardIdentity = Readonly<{
  workspaceId: string;
  userId: string;
  sessionId: string;
}>;

/**
 * What happened to one data page card. A card with no status is pending.
 * `isReported` is set once the agent has read the line about it.
 */
export type AgentDataPageCardStatus =
  | {
      status: "confirmed";
      dataPageId: string;
      dataPageName: string;
      /** Added to the open editor, which still needs saving. */
      isUnsaved: boolean;
      isReported: boolean;
    }
  | { status: "cancelled"; isReported: boolean }
  | {
      status: "failed";
      reason: "stale" | "network" | "unavailable" | "map_unavailable";
    };

/** A confirmed or cancelled card the agent has not heard about. */
export type UnreportedDataPageCard = {
  cardId: string;
  status: Extract<
    AgentDataPageCardStatus,
    { status: "confirmed" | "cancelled" }
  >;
};

type StoredCards = Record<string, AgentDataPageCardStatus>;

const listeners = new Set<() => void>();

function _storageKey(identity: AgentDataPageCardIdentity): string {
  const { workspaceId, userId, sessionId } = identity;
  return `ava.chat.dataPageCards.${workspaceId}.${userId}.${sessionId}`;
}

/**
 * Where an older version of the app kept a session's record. It is read until
 * the first write, which moves everything to the current key.
 */
function _oldStorageKey(identity: AgentDataPageCardIdentity): string {
  const { workspaceId, userId, sessionId } = identity;
  return `${OLD_PAGE_CARDS_KEY}.${workspaceId}.${userId}.${sessionId}`;
}

function _hasIdentity(identity: AgentDataPageCardIdentity): boolean {
  return [identity.workspaceId, identity.userId, identity.sessionId].every(
    (part) => {
      return part.length > 0;
    },
  );
}

function _isStatus(value: unknown): value is AgentDataPageCardStatus {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  switch (record.status) {
    case "confirmed":
      return (
        typeof record.dataPageId === "string" &&
        typeof record.dataPageName === "string" &&
        typeof record.isUnsaved === "boolean" &&
        typeof record.isReported === "boolean"
      );
    case "cancelled":
      return typeof record.isReported === "boolean";
    case "failed":
      return ["stale", "network", "unavailable", "map_unavailable"].includes(
        String(record.reason),
      );
    default:
      return false;
  }
}

function _parseCards(raw: string | null): StoredCards {
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (typeof parsed !== "object" || parsed === null) {
      return {};
    }
    return Object.fromEntries(
      Object.entries(parsed).filter(([, status]) => {
        return _isStatus(status);
      }),
    ) as StoredCards;
  } catch {
    return {};
  }
}

function _readRaw(identity: AgentDataPageCardIdentity): string | null {
  try {
    const current = window.localStorage.getItem(_storageKey(identity));
    const old =
      current === null
        ? window.localStorage.getItem(_oldStorageKey(identity))
        : null;
    return old === null ? current : translateStoredNames(old);
  } catch {
    return null;
  }
}

function _read(identity: AgentDataPageCardIdentity): StoredCards {
  return _hasIdentity(identity) ? _parseCards(_readRaw(identity)) : {};
}

function _notify(): void {
  listeners.forEach((listener) => {
    listener();
  });
}

function _write({
  identity,
  cards,
}: {
  identity: AgentDataPageCardIdentity;
  cards: StoredCards;
}): boolean {
  if (!_hasIdentity(identity)) {
    return false;
  }
  try {
    window.localStorage.setItem(_storageKey(identity), JSON.stringify(cards));
    window.localStorage.removeItem(_oldStorageKey(identity));
  } catch {
    return false;
  }
  _notify();
  return true;
}

function _isUnreported(
  entry: [string, AgentDataPageCardStatus],
): entry is [string, UnreportedDataPageCard["status"]] {
  const [, status] = entry;
  return status.status !== "failed" && !status.isReported;
}

/**
 * Remembers what the user did with each data page confirm card the agent
 * showed, one localStorage record per chat session beside its thread and
 * tray. A card is pending until it has a status, so a card never shown
 * leaves nothing behind.
 *
 * Written by the card as the user confirms, cancels, or retries. Read when
 * a turn starts, to tell the agent about resolved cards it has not heard
 * about. A write returns false when storage refuses it, leaving the old
 * record in place.
 */
export const AgentDataPageCardStore = {
  /** Sets status. */
  setStatus: (
    identity: AgentDataPageCardIdentity,
    cardId: string,
    status: AgentDataPageCardStatus,
  ): boolean => {
    return _write({
      identity,
      cards: { ..._read(identity), [cardId]: status },
    });
  },
  /** Confirmed and cancelled cards the agent has not heard about, in order. */
  listUnreported: (
    identity: AgentDataPageCardIdentity,
  ): UnreportedDataPageCard[] => {
    return Object.entries(_read(identity))
      .filter(_isUnreported)
      .map(([cardId, status]) => {
        return { cardId, status };
      });
  },
  /** Mark reported exposed by `AgentDataPageCardStore`. */
  markReported: (
    identity: AgentDataPageCardIdentity,
    cardIds: readonly string[],
  ): boolean => {
    const reportedIds = new Set(cardIds);
    const marked = Object.fromEntries(
      Object.entries(_read(identity)).map(([cardId, status]) => {
        return reportedIds.has(cardId) && status.status !== "failed"
          ? [cardId, { ...status, isReported: true }]
          : [cardId, status];
      }),
    ) as StoredCards;
    return _write({ identity, cards: marked });
  },
  /** Makes a card pending again, as Retry does after a failed save. */
  clearStatus: (
    identity: AgentDataPageCardIdentity,
    cardId: string,
  ): boolean => {
    const remaining = Object.fromEntries(
      Object.entries(_read(identity)).filter(([storedId]) => {
        return storedId !== cardId;
      }),
    );
    return _write({ identity, cards: remaining });
  },
  /** Deletes the whole session's record, as closing the session does. */
  clear: (identity: AgentDataPageCardIdentity): void => {
    try {
      window.localStorage.removeItem(_storageKey(identity));
      window.localStorage.removeItem(_oldStorageKey(identity));
    } catch {
      // A failed delete leaves a record no index names. It is harmless.
    }
  },
  /** Calls the listener after any write. Returns the unsubscribe function. */
  subscribe: (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

/**
 * One card's status, or undefined while it is pending. Re-renders when any
 * card's status changes, so a card can swap from its confirm buttons to its
 * result without the caller threading state.
 */
export function useAgentDataPageCardStatus(
  identity: AgentDataPageCardIdentity | undefined,
  cardId: string,
): AgentDataPageCardStatus | undefined {
  const raw = useSyncExternalStore(AgentDataPageCardStore.subscribe, () => {
    return identity ? _readRaw(identity) : null;
  });
  return useMemo(() => {
    return _parseCards(raw)[cardId];
  }, [raw, cardId]);
}
