import { HostedUserMessage } from "$/agent/HostedUserMessage/HostedUserMessage";
import type { HostedUserMessageDecision } from "$/agent/HostedUserMessage/HostedUserMessage";
import type { ChatModelRunResult } from "@assistant-ui/react";

/** Chat identity and generation owning a pending hosted consent decision. */
export type PendingHostedConsentScope = {
  workspaceId: string;
  userId: string | undefined;
  sessionId: string | undefined;
  generation: number;
};

/** Uncommitted hosted consent decision bound to one assistant message. */
export type PendingHostedConsentEntry = PendingHostedConsentScope & {
  assistantMessageId: string;
  userMessageId: string | undefined;
  decision: HostedUserMessageDecision;
};

/** Active-turn handle for recording, clearing, and wrapping a decision. */
export type HostedConsentTracker = {
  scope: PendingHostedConsentScope;
  record: (decision: HostedUserMessageDecision | undefined) => void;
  clear: () => void;
  wrap: (result: ChatModelRunResult) => ChatModelRunResult;
};

type CreateTurnTrackerOptions = {
  pending: Map<string, PendingHostedConsentEntry>;
  scope: PendingHostedConsentScope;
  assistantMessageId: string | undefined;
  userMessageId: string | undefined;
  isGenerationStale: () => boolean;
  isTurnAbandoned: () => boolean;
};

function _isSameScope(
  options: Readonly<{
    entry: PendingHostedConsentScope;
    scope: PendingHostedConsentScope;
  }>,
): boolean {
  const { entry, scope } = options;
  return (
    entry.workspaceId === scope.workspaceId &&
    entry.userId === scope.userId &&
    entry.sessionId === scope.sessionId &&
    entry.generation === scope.generation
  );
}

function _matchesMessage(
  options: Readonly<{
    entry: PendingHostedConsentEntry;
    scope: PendingHostedConsentScope;
    previousMessage: Readonly<{ id?: string; role: string }> | undefined;
  }>,
): boolean {
  const { entry, scope, previousMessage } = options;
  if (!_isSameScope({ entry, scope })) {
    return false;
  }
  return (
    entry.userMessageId === undefined ||
    (previousMessage?.role === "user" &&
      previousMessage.id === entry.userMessageId)
  );
}

function _createTurnTracker(
  options: Readonly<CreateTurnTrackerOptions>,
): HostedConsentTracker {
  const { pending, scope, assistantMessageId, userMessageId } = options;
  let decision: HostedUserMessageDecision | undefined;
  const write = (nextDecision: HostedUserMessageDecision | undefined): void => {
    decision = nextDecision;
    if (!assistantMessageId) {
      return;
    }
    if (nextDecision === undefined) {
      pending.delete(assistantMessageId);
      return;
    }
    pending.set(assistantMessageId, {
      ...scope,
      assistantMessageId,
      userMessageId,
      decision: nextDecision,
    });
  };
  return {
    scope,
    record: (nextDecision) => {
      if (!options.isTurnAbandoned()) {
        write(nextDecision);
      }
    },
    clear: () => {
      if (!options.isGenerationStale()) {
        write(undefined);
      }
    },
    wrap: (result) => {
      return !options.isGenerationStale() && decision
        ? HostedUserMessage.markDecision(result, decision)
        : result;
    },
  };
}

/**
 * Tracks, overlays, and prunes uncommitted hosted user-message consent
 * decisions held on a stable runtime ref before the adapter returns. Used by
 * `useChatRuntimeRefs`, `useChatSessionLifecycle`, `createChatModelAdapter`,
 * and `prepareTurnConsent`.
 */
export const PendingHostedConsent = {
  /** Builds a per-turn tracker bound to one scoped assistant message. */
  createTurnTracker: _createTurnTracker,

  /** Returns a copy overlaying matching uncommitted decisions on assistants. */
  applyToMessages: <
    Message extends Readonly<{
      id?: string;
      role: string;
      metadata?: { custom?: Record<string, unknown> };
    }>,
  >(
    options: Readonly<{
      messages: readonly Message[];
      pending: ReadonlyMap<string, PendingHostedConsentEntry> | undefined;
      scope: Readonly<PendingHostedConsentScope>;
    }>,
  ): Message[] => {
    const { messages, pending, scope } = options;
    if (!pending || pending.size === 0) {
      return [...messages];
    }
    return messages.map((message, index) => {
      if (
        message.role !== "assistant" ||
        !message.id ||
        HostedUserMessage.getDecision(message.metadata) !== undefined
      ) {
        return message;
      }
      const entry = pending.get(message.id);
      if (
        !entry ||
        !_matchesMessage({ entry, scope, previousMessage: messages[index - 1] })
      ) {
        return message;
      }
      return HostedUserMessage.markDecision(message, entry.decision);
    });
  },

  /** Drops entries from other scopes or already committed in `messages`. */
  prune: (
    options: Readonly<{
      pending: Map<string, PendingHostedConsentEntry> | undefined;
      messages: ReadonlyArray<
        Readonly<{
          id?: string;
          role: string;
          metadata?: Readonly<{ custom?: Record<string, unknown> }>;
        }>
      >;
      scope: Readonly<PendingHostedConsentScope>;
    }>,
  ): void => {
    const { pending, messages, scope } = options;
    if (!pending || pending.size === 0) {
      return;
    }
    const committedIds = new Set(
      messages.flatMap((message) => {
        return message.role === "assistant" &&
          message.id &&
          HostedUserMessage.getDecision(message.metadata) !== undefined
          ? [message.id]
          : [];
      }),
    );
    [...pending.entries()].forEach(([assistantMessageId, entry]) => {
      if (
        !_isSameScope({ entry, scope }) ||
        committedIds.has(assistantMessageId)
      ) {
        pending.delete(assistantMessageId);
      }
    });
  },
};
