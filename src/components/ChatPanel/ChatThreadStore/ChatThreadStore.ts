import { pick, prop } from "@avandar/utils";
import { HostedUserMessage } from "$/agent/HostedUserMessage/HostedUserMessage";
import { LocalRecordCaches } from "@/clients/localRecords/LocalRecordCaches";
import { ChatViewEvent } from "@/components/ChatPanel/ChatViewEvent/ChatViewEvent";
import { isSameStoredValue } from "@/components/ChatPanel/isSameStoredValue";
import type {
  ChatClarifyRequest,
  ChatProposedCaseType,
} from "$/types/chat.types";
import type { LocalRecordAddress } from "@/clients/localRecords/LocalRecordCaches";
import type { ThreadMessageLike } from "@assistant-ui/react";

/**
 * Workspace, user, and optional session that identify a persisted chat
 * thread slot. `ChatThreadStore` uses this to pick the record. The project is
 * the one that this browser serves, unless another is given.
 */
export type ChatThreadIdentity = {
  workspaceId: string;
  userId: string;
  sessionId?: string;
  project?: string;
};

/**
 * A clarification card stored on the thread, including the optional
 * audit id the UI uses to correlate the answer.
 */
export type StoredPendingClarification = ChatClarifyRequest & {
  auditId?: string;
};

/**
 * The persisted chat thread blob: committed messages plus any pending
 * clarification or case-type draft cards.
 */
export type StoredChatThread = {
  messages: ThreadMessageLike[];
  pendingClarification?: StoredPendingClarification;
  pendingCaseTypeDraft?: ChatProposedCaseType;
};

/** The cards of a chat that wait for the person to answer or decide. */
export type StoredChatCards = Omit<StoredChatThread, "messages">;

type StorableChatThread = Omit<StoredChatThread, "messages"> & {
  messages: readonly ThreadMessageLike[];
};

type WriteRecordOptions = ChatThreadIdentity & StorableChatThread;

function _messageText(message: ThreadMessageLike): string {
  if (typeof message.content === "string") {
    return message.content;
  }
  return message.content
    .filter((part): part is { type: "text"; text: string } => {
      return part.type === "text";
    })
    .map(prop("text"))
    .join("\n");
}

function _isViewChangeMessage(message: ThreadMessageLike): boolean {
  if (ChatViewEvent.isInternal(message.metadata)) {
    return true;
  }
  return ChatViewEvent.isViewChangeContent(_messageText(message));
}

function _stripTrailingViewEvents(
  messages: readonly ThreadMessageLike[],
): ThreadMessageLike[] {
  const lastCommittedIndex = messages.findLastIndex((message) => {
    return !_isViewChangeMessage(message);
  });
  return lastCommittedIndex < 0
    ? []
    : [...messages.slice(0, lastCommittedIndex + 1)];
}

function _hasIdentity(options: Readonly<ChatThreadIdentity>): boolean {
  return options.workspaceId.length > 0 && options.userId.length > 0;
}

function _getAddress(
  options: Readonly<ChatThreadIdentity>,
): LocalRecordAddress {
  const { workspaceId, userId, project, sessionId } = options;
  return {
    owner: { workspaceId, userId, project },
    kind: "ChatThread",
    rowId: sessionId || "legacy",
  };
}

/**
 * Keeps only the outcome and the approved wording of a consent decision, so
 * nothing that came with the approval is stored. Keeps nothing of a decision
 * that is not valid.
 */
function _toStoredMessage(message: ThreadMessageLike): ThreadMessageLike {
  const decision = HostedUserMessage.getDecision(message.metadata);
  return decision
    ? HostedUserMessage.markDecision(message, decision)
    : HostedUserMessage.removeDecision(message);
}

function _isNonNullObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function _parseStoredThread(parsed: unknown): StoredChatThread {
  if (!_isNonNullObject(parsed) || !Array.isArray(parsed.messages)) {
    return { messages: [] };
  }
  const record: StoredChatThread = {
    // JSON.parse cannot prove ThreadMessageLike[]; array-ness is checked.
    messages: parsed.messages as ThreadMessageLike[],
  };
  if (_isNonNullObject(parsed.pendingClarification)) {
    record.pendingClarification =
      parsed.pendingClarification as StoredPendingClarification;
  }
  if (_isNonNullObject(parsed.pendingCaseTypeDraft)) {
    record.pendingCaseTypeDraft =
      parsed.pendingCaseTypeDraft as ChatProposedCaseType;
  }
  return record;
}

function _toStoredThread(
  options: Readonly<StorableChatThread>,
): StoredChatThread {
  return {
    messages: _stripTrailingViewEvents(options.messages).map(_toStoredMessage),
    pendingClarification: options.pendingClarification,
    pendingCaseTypeDraft: options.pendingCaseTypeDraft,
  };
}

/** Returns the stored record with its changed cards, if any may change. */
function _replaceCards(
  options: Readonly<{
    current: unknown;
    from: StoredChatCards;
    to: StoredChatCards;
  }>,
): object | undefined {
  const { current, from, to } = options;
  if (!_isNonNullObject(current)) {
    return undefined;
  }
  const changedFields = (
    ["pendingClarification", "pendingCaseTypeDraft"] as const
  ).filter((field) => {
    return (
      !isSameStoredValue({ left: from[field], right: to[field] }) &&
      isSameStoredValue({ left: from[field], right: current[field] })
    );
  });
  return changedFields.length > 0
    ? { ...current, ...pick(to, changedFields) }
    : undefined;
}

/**
 * Persists the live chat thread on this device, keyed by workspace, user,
 * and optional session. Open the owner in `LocalRecordCaches` before reading:
 * until its records are loaded, every thread reads as empty.
 *
 * Used by `useAvandarChatRuntime`, `useChatSessionLifecycle`,
 * `useCaseTypeDraftCreation`, `ChatSessionStore`, `saveThread`,
 * `restoreThread` and `loadChatSessionState`. Pending cards are kept on the
 * same record as the messages.
 */
export const ChatThreadStore = {
  /** Tells whether the slot holds a thread. */
  has: (options: Readonly<ChatThreadIdentity>): boolean => {
    return (
      _hasIdentity(options) &&
      LocalRecordCaches.read(_getAddress(options)) !== undefined
    );
  },

  /**
   * Reads the persisted thread record, or `{ messages: [] }` when the slot
   * is missing or invalid. Copies pending cards only when each is a
   * non-null object.
   */
  readRecord: (options: Readonly<ChatThreadIdentity>): StoredChatThread => {
    return _hasIdentity(options)
      ? _parseStoredThread(LocalRecordCaches.read(_getAddress(options)))
      : { messages: [] };
  },

  /**
   * Persists a thread record, omitting a trailing pending view change.
   * Resolves to false when storage refuses the write. The record then stays
   * readable until its owner is closed, but it does not survive a restart.
   */
  writeRecord: async (
    options: Readonly<WriteRecordOptions>,
  ): Promise<boolean> => {
    return (
      _hasIdentity(options) &&
      LocalRecordCaches.write(_getAddress(options), _toStoredThread(options))
    );
  },

  /**
   * Reads committed thread messages, or an empty array when missing or
   * invalid.
   */
  read: (options: Readonly<ChatThreadIdentity>): ThreadMessageLike[] => {
    return ChatThreadStore.readRecord(options).messages;
  },

  /**
   * Persists committed thread messages, omitting a trailing pending view
   * change. Leaves any stored pending cards in place.
   */
  write: async (
    options: Readonly<
      ChatThreadIdentity & { messages: readonly ThreadMessageLike[] }
    >,
  ): Promise<boolean> => {
    return (
      _hasIdentity(options) &&
      LocalRecordCaches.update(_getAddress(options), (current) => {
        return _toStoredThread({
          ..._parseStoredThread(current),
          messages: options.messages,
        });
      })
    );
  },

  /**
   * Changes the pending cards of a stored thread from `from` to `to` and
   * leaves its messages alone. A card changes only while the thread still
   * holds the one in `from`, so a newer card stays. Does nothing for a thread
   * that is not stored, so a deleted chat does not come back.
   */
  replaceCards: async (
    options: Readonly<
      ChatThreadIdentity & { from: StoredChatCards; to: StoredChatCards }
    >,
  ): Promise<boolean> => {
    const { from, to } = options;
    return (
      _hasIdentity(options) &&
      LocalRecordCaches.update(_getAddress(options), (current) => {
        return _replaceCards({ current, from, to });
      })
    );
  },

  /**
   * Reads the unscoped thread record from before chats had sessions,
   * ignoring any session id on `options`.
   */
  readLegacy: (options: Readonly<ChatThreadIdentity>): StoredChatThread => {
    return ChatThreadStore.readRecord({ ...options, sessionId: undefined });
  },

  /** Removes the persisted thread slot for the given identity. */
  clear: (options: Readonly<ChatThreadIdentity>): void => {
    if (_hasIdentity(options)) {
      void LocalRecordCaches.remove(_getAddress(options));
    }
  },

  /**
   * Removes the unscoped thread slot from before chats had sessions,
   * ignoring any session id on `options`.
   */
  clearLegacy: (options: Readonly<ChatThreadIdentity>): void => {
    ChatThreadStore.clear({ ...options, sessionId: undefined });
  },
};
