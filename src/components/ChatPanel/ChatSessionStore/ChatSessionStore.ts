import { LocalRecordCaches } from "@/clients/localRecords/LocalRecordCaches";
import { AgentDashboardCardStore } from "@/components/ChatPanel/AgentDashboardCardStore/AgentDashboardCardStore";
import { ChatContextTrayStore } from "@/components/ChatPanel/ChatContextTrayStore/ChatContextTrayStore";
import {
  addChatSession,
  archiveChatSession,
  createChatSessionIndex,
  deleteArchivedChatSession,
  parseChatSessionIndex,
} from "@/components/ChatPanel/ChatSessionIndex/ChatSessionIndex";
import { ChatThreadStore } from "@/components/ChatPanel/ChatThreadStore/ChatThreadStore";
import { isSameStoredValue } from "@/components/ChatPanel/isSameStoredValue";
import type { LocalRecordAddress } from "@/clients/localRecords/LocalRecordCaches";
import type {
  ChatSessionIndex,
  ChatSessionKind,
} from "@/components/ChatPanel/ChatSessionIndex/ChatSessionIndex";

type ChatSessionIdentity = {
  workspaceId: string;
  userId: string;
  project?: string;
};

/**
 * The lists that are being created from the chat of a person who had no list
 * yet, by owner. A list is stored after its thread, so it cannot be read
 * back until then.
 */
const MIGRATING_INDEXES = new Map<string, ChatSessionIndex>();

function _hasIdentity(identity: Readonly<ChatSessionIdentity>): boolean {
  return identity.workspaceId.length > 0 && identity.userId.length > 0;
}

function _getAddress(
  identity: Readonly<ChatSessionIdentity>,
): LocalRecordAddress {
  const { workspaceId, userId, project } = identity;
  return {
    owner: { workspaceId, userId, project },
    kind: "ChatSessionIndex",
    rowId: "index",
  };
}

async function _writeIndex({
  identity,
  index,
}: {
  identity: Readonly<ChatSessionIdentity>;
  index: Readonly<ChatSessionIndex>;
}): Promise<boolean> {
  return (
    _hasIdentity(identity) &&
    LocalRecordCaches.write(_getAddress(identity), index)
  );
}

function _createDataIndex(): ChatSessionIndex {
  return createChatSessionIndex({
    id: crypto.randomUUID(),
    kind: "data",
  });
}

function _clearSession({
  identity,
  sessionId,
}: {
  identity: Readonly<ChatSessionIdentity>;
  sessionId: string;
}): void {
  ChatThreadStore.clear({ ...identity, sessionId });
  ChatContextTrayStore.clear({ ...identity, sessionId });
  AgentDashboardCardStore.clear({ ...identity, sessionId });
}

/**
 * Stores the pre-session chat as the only session of `index`. The old chat
 * is deleted last. If any step fails it stays, and the next load tries again.
 */
async function _storeMigratedChat(
  options: Readonly<{
    identity: Readonly<ChatSessionIdentity>;
    index: ChatSessionIndex;
  }>,
): Promise<void> {
  const { identity, index } = options;
  const session = { ...identity, sessionId: index.selectedId };
  const refs = ChatContextTrayStore.readLegacy(identity);
  const didWriteSession = await Promise.all([
    ChatThreadStore.writeRecord({
      ...session,
      ...ChatThreadStore.readLegacy(identity),
    }),
    refs.length === 0 || ChatContextTrayStore.write({ ...session, refs }),
  ]);
  // The person may already have changed the list. The newer one then stays.
  const didMigrate =
    didWriteSession.every(Boolean) &&
    (await LocalRecordCaches.update(_getAddress(identity), (current) => {
      return current === undefined ? index : undefined;
    }));
  if (didMigrate) {
    ChatThreadStore.clearLegacy(identity);
    ChatContextTrayStore.clearLegacy(identity);
    return;
  }
  await LocalRecordCaches.remove(_getAddress(identity), (current) => {
    return isSameStoredValue({ left: current, right: index });
  });
  _clearSession({ identity, sessionId: index.selectedId });
}

function _migrateLegacyChat(
  identity: Readonly<ChatSessionIdentity>,
): ChatSessionIndex {
  const migrationKey = JSON.stringify(_getAddress(identity).owner);
  const migrating = MIGRATING_INDEXES.get(migrationKey);
  if (migrating) {
    return migrating;
  }
  const index = _createDataIndex();
  MIGRATING_INDEXES.set(migrationKey, index);
  void _storeMigratedChat({ identity, index }).finally(() => {
    MIGRATING_INDEXES.delete(migrationKey);
  });
  return index;
}

/**
 * Loads a workspace-user session index, migrating the pre-session chat when
 * no index exists and creating an open data session when needed.
 *
 * Call it only once the owner's records are `ready` in `LocalRecordCaches`.
 * Before that a missing index is not known to be missing, and creating one
 * would replace it.
 */
export function loadChatSessions(
  identity: Readonly<ChatSessionIdentity>,
): ChatSessionIndex {
  if (!_hasIdentity(identity)) {
    return createChatSessionIndex({ id: "local", kind: "data" });
  }
  const stored = LocalRecordCaches.read(_getAddress(identity));
  if (stored === undefined) {
    return _migrateLegacyChat(identity);
  }
  const parsed = parseChatSessionIndex(stored);
  if (!parsed) {
    const index = _createDataIndex();
    void _writeIndex({ identity, index });
    return index;
  }
  if (parsed.openIds.length > 0) {
    return parsed;
  }
  const index = addChatSession(parsed, {
    id: crypto.randomUUID(),
    kind: "data",
  });
  void _writeIndex({ identity, index });
  return index;
}

/**
 * Returns which composer a stored session uses, or undefined when the list
 * does not name the session.
 */
export function readChatSessionKind(
  identity: Readonly<ChatSessionIdentity>,
  sessionId: string,
): ChatSessionKind | undefined {
  const index = parseChatSessionIndex(
    LocalRecordCaches.read(_getAddress(identity)),
  );
  return index?.sessions[sessionId]?.kind;
}

/**
 * Writes an index, then deletes the records of a session that it no longer
 * names. They stay when the index was not stored, because the old list still
 * names them.
 */
async function _writeIndexAndClear(
  options: Readonly<{
    identity: Readonly<ChatSessionIdentity>;
    index: ChatSessionIndex;
    removedSessionId: string | undefined;
  }>,
): Promise<void> {
  const { identity, index, removedSessionId } = options;
  const didWriteIndex = await _writeIndex({ identity, index });
  if (didWriteIndex && removedSessionId) {
    _clearSession({ identity, sessionId: removedSessionId });
  }
}

/**
 * Archives a session, persists its replacement index, and removes the
 * thread, tray, and dashboard card statuses of any archived session evicted
 * by the cap after that write succeeds.
 */
export function archiveStoredChatSession(
  identity: Readonly<ChatSessionIdentity>,
  index: Readonly<ChatSessionIndex>,
  sessionId: string,
): ChatSessionIndex {
  const result = archiveChatSession(index, {
    sessionId,
    replacementId: crypto.randomUUID(),
  });
  void _writeIndexAndClear({
    identity,
    index: result.index,
    removedSessionId: result.evictedSessionId,
  });
  return result.index;
}

/** Persists an already-updated session index and returns it unchanged. */
export function commitChatSessionIndex(
  identity: Readonly<ChatSessionIdentity>,
  index: Readonly<ChatSessionIndex>,
): ChatSessionIndex {
  void _writeIndex({ identity, index });
  return index;
}

/**
 * Deletes an archived session from the index and clears its stored thread,
 * tray, and dashboard card statuses only after the updated index is
 * persisted.
 */
export function deleteStoredChatSession(
  identity: Readonly<ChatSessionIdentity>,
  index: Readonly<ChatSessionIndex>,
  sessionId: string,
): ChatSessionIndex {
  const nextIndex = deleteArchivedChatSession(index, sessionId);
  void _writeIndexAndClear({
    identity,
    index: nextIndex,
    removedSessionId: index.archivedIds.includes(sessionId)
      ? sessionId
      : undefined,
  });
  return nextIndex;
}
