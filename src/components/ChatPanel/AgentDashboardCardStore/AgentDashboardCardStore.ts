import type { LocalRecordAddress } from "@/clients/localRecords/LocalRecordCaches";
import { useMemo, useSyncExternalStore } from "react";
import { LocalRecordCaches } from "@/clients/localRecords/LocalRecordCaches";

/** The workspace, user, and session a dashboard card belongs to. */
export type AgentDashboardCardIdentity = Readonly<{
  workspaceId: string;
  userId: string;
  sessionId: string;
}>;

/**
 * What happened to one dashboard card. A card with no status is pending.
 * `isReported` is set once the agent has read the line about it.
 */
export type AgentDashboardCardStatus =
  | {
      status: "confirmed";
      dashboardId: string;
      dashboardName: string;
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
export type UnreportedDashboardCard = {
  cardId: string;
  status: Extract<
    AgentDashboardCardStatus,
    { status: "confirmed" | "cancelled" }
  >;
};

type StoredCards = Record<string, AgentDashboardCardStatus>;

const listeners = new Set<() => void>();

function _getAddress(
  identity: AgentDashboardCardIdentity,
): LocalRecordAddress {
  const { workspaceId, userId, sessionId } = identity;
  return {
    owner: { workspaceId, userId },
    kind: "AgentDashboardCards",
    rowId: sessionId,
  };
}

function _hasIdentity(identity: AgentDashboardCardIdentity): boolean {
  return [identity.workspaceId, identity.userId, identity.sessionId].every(
    (part) => {
      return part.length > 0;
    },
  );
}

function _isStatus(value: unknown): value is AgentDashboardCardStatus {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  switch (record.status) {
    case "confirmed":
      return (
        typeof record.dashboardId === "string" &&
        typeof record.dashboardName === "string" &&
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

function _parseCards(stored: unknown): StoredCards {
  if (typeof stored !== "object" || stored === null) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(stored).filter(([, status]) => {
      return _isStatus(status);
    }),
  ) as StoredCards;
}

/** Returns the stored statuses, the same object until one changes. */
function _readStored(identity: AgentDashboardCardIdentity): unknown {
  return _hasIdentity(identity)
    ? LocalRecordCaches.read(_getAddress(identity))
    : undefined;
}

function _notify(): void {
  listeners.forEach((listener) => {
    listener();
  });
}

/**
 * Changes a session's statuses. It also works after the person left the
 * workspace, for example when a dashboard is saved late.
 */
async function _update(
  options: Readonly<{
    identity: AgentDashboardCardIdentity;
    change: (cards: StoredCards) => StoredCards;
  }>,
): Promise<boolean> {
  const { identity, change } = options;
  if (!_hasIdentity(identity)) {
    return false;
  }
  const update = LocalRecordCaches.update(_getAddress(identity), (current) => {
    return change(_parseCards(current));
  });
  _notify();
  const isStored = await update;
  // A change to records that are not loaded is readable only now.
  _notify();
  return isStored;
}

function _isUnreported(
  entry: [string, AgentDashboardCardStatus],
): entry is [string, UnreportedDashboardCard["status"]] {
  const [, status] = entry;
  return status.status !== "failed" && !status.isReported;
}

/**
 * Remembers what the user did with each dashboard confirm card the agent
 * showed, one record per chat session beside its thread and tray. A card is
 * pending until it has a status, so a card never shown leaves nothing behind.
 *
 * Written by the card as the user confirms, cancels, or retries. Read when
 * a turn starts, to tell the agent about resolved cards it has not heard
 * about. A change resolves to false when storage refuses it. The card still
 * shows it until the owner is closed, so its block is not added twice.
 */
export const AgentDashboardCardStore = {
  /** Records what happened to one card. */
  setStatus: (
    identity: AgentDashboardCardIdentity,
    cardId: string,
    status: AgentDashboardCardStatus,
  ): Promise<boolean> => {
    return _update({
      identity,
      change: (cards) => {
        return { ...cards, [cardId]: status };
      },
    });
  },
  /** Confirmed and cancelled cards the agent has not heard about, in order. */
  listUnreported: (
    identity: AgentDashboardCardIdentity,
  ): UnreportedDashboardCard[] => {
    return Object.entries(_parseCards(_readStored(identity)))
      .filter(_isUnreported)
      .map(([cardId, status]) => {
        return { cardId, status };
      });
  },
  /** Remembers that the agent has heard what happened to the given cards. */
  markReported: (
    identity: AgentDashboardCardIdentity,
    cardIds: readonly string[],
  ): Promise<boolean> => {
    const reportedIds = new Set(cardIds);
    return _update({
      identity,
      change: (cards) => {
        return Object.fromEntries(
          Object.entries(cards).map(([cardId, status]) => {
            return reportedIds.has(cardId) && status.status !== "failed"
              ? [cardId, { ...status, isReported: true }]
              : [cardId, status];
          }),
        ) as StoredCards;
      },
    });
  },
  /** Makes a card pending again, as Retry does after a failed save. */
  clearStatus: (
    identity: AgentDashboardCardIdentity,
    cardId: string,
  ): Promise<boolean> => {
    return _update({
      identity,
      change: (cards) => {
        return Object.fromEntries(
          Object.entries(cards).filter(([storedId]) => {
            return storedId !== cardId;
          }),
        );
      },
    });
  },
  /** Deletes the whole session's record, as closing the session does. */
  clear: (identity: AgentDashboardCardIdentity): void => {
    if (_hasIdentity(identity)) {
      void LocalRecordCaches.remove(_getAddress(identity));
    }
  },
  /**
   * Calls the listener when a status changes, and again once storage has
   * taken or refused the change. Returns the unsubscribe function.
   */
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
export function useAgentDashboardCardStatus(
  identity: AgentDashboardCardIdentity | undefined,
  cardId: string,
): AgentDashboardCardStatus | undefined {
  const stored = useSyncExternalStore(AgentDashboardCardStore.subscribe, () => {
    return identity ? _readStored(identity) : undefined;
  });
  return useMemo(() => {
    return _parseCards(stored)[cardId];
  }, [stored, cardId]);
}
