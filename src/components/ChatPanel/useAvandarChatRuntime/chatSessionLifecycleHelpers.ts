/** Persistence and owner helpers shared by `useChatSessionLifecycle`. */
import { BROWSER_PROJECT } from "@/clients/localRecords/createBrowserStorageLocalStore/createBrowserStorageLocalStore";
import { LocalRecordCaches } from "@/clients/localRecords/LocalRecordCaches";
import { ChatContextTrayStore } from "@/components/ChatPanel/ChatContextTrayStore/ChatContextTrayStore";
import { readChatSessionKind } from "@/components/ChatPanel/ChatSessionStore/ChatSessionStore";
import { ChatThreadStore } from "@/components/ChatPanel/ChatThreadStore/ChatThreadStore";
import { ChatViewEvent } from "@/components/ChatPanel/ChatViewEvent/ChatViewEvent";
import { PendingHostedConsent } from "@/components/ChatPanel/useAvandarChatRuntime/PendingHostedConsent";
import { makeNewChatThreadMessagesFromPageContext } from "@/components/ChatPanel/useChatViewTranscript/makeThreadMessagesFromSnapshot";
import { makeLikeFromThreadMessage } from "@/components/ChatPanel/useChatViewTranscript/threadMessageHelpers";
import { Logger } from "@/utils/Logger";
import type {
  ChatSessionIndex,
  ChatSessionKind,
} from "@/components/ChatPanel/ChatSessionIndex/ChatSessionIndex";
import type { StoredChatThread } from "@/components/ChatPanel/ChatThreadStore/ChatThreadStore";
import type {
  ActiveSessionSnapshot,
  ChatRuntimeRefs,
  ContextTrayRefs,
} from "@/components/ChatPanel/useAvandarChatRuntime/useChatRuntimeRefs";
import type { ThreadMessageLike, useLocalRuntime } from "@assistant-ui/react";

type LocalRuntime = ReturnType<typeof useLocalRuntime>;

const EMPTY_RUNTIME_KEY = "__empty__";

/** Cleared snapshot used when no workspace, user, and session is active. */
export const EMPTY_ACTIVE_SESSION_SNAPSHOT: ActiveSessionSnapshot = {
  workspaceId: undefined,
  userId: undefined,
  sessionId: undefined,
  sessionKind: "data",
  contextTray: [],
  pendingClarification: undefined,
  pendingCaseTypeDraft: undefined,
};

/** Complete workspace, user, and session owner of a persisted chat thread. */
export type ChatSessionOwner = {
  workspaceId: string;
  userId: string;
  sessionId: string;
};

/** Builds a collision-free React key isolating one owner-session runtime. */
export function buildChatSessionRuntimeKey(
  options: Readonly<{
    workspaceId: string | undefined;
    userId: string | undefined;
    sessionId: string | undefined;
  }>,
): string {
  const { workspaceId, userId, sessionId } = options;
  return workspaceId && userId && sessionId
    ? JSON.stringify([workspaceId, userId, sessionId])
    : EMPTY_RUNTIME_KEY;
}

/** Stored thread, tray, and kickoff metadata read when entering a session. */
export type LoadedChatSessionState = StoredChatThread & {
  sessionKind: ChatSessionKind;
  shouldStartKickoff: boolean;
  contextTray: ContextTrayRefs;
};

/** Extracts the complete owner from `snapshot`, or undefined when unset. */
export function getChatSessionOwner(
  snapshot: Readonly<ActiveSessionSnapshot>,
): ChatSessionOwner | undefined {
  return snapshot.workspaceId && snapshot.userId && snapshot.sessionId
    ? {
        workspaceId: snapshot.workspaceId,
        userId: snapshot.userId,
        sessionId: snapshot.sessionId,
      }
    : undefined;
}

/** Returns whether two optional session owners identify the same slot. */
export function isSameChatSessionOwner(
  options: Readonly<{
    left: ChatSessionOwner | undefined;
    right: ChatSessionOwner | undefined;
  }>,
): boolean {
  const { left, right } = options;
  return (
    left !== undefined &&
    right !== undefined &&
    left.workspaceId === right.workspaceId &&
    left.userId === right.userId &&
    left.sessionId === right.sessionId
  );
}

/** Serializes the live thread with uncommitted hosted consent decisions. */
export function serializeOwnedSessionMessages(
  options: Readonly<{
    refs: ChatRuntimeRefs;
    runtime: LocalRuntime;
    owner: ChatSessionOwner;
  }>,
): ThreadMessageLike[] {
  const { refs, runtime, owner } = options;
  return PendingHostedConsent.applyToMessages({
    messages: runtime.thread.getState().messages.map(makeLikeFromThreadMessage),
    pending: refs.pendingHostedConsentRef.current,
    scope: { ...owner, generation: refs.chatGenerationRef.current },
  });
}

/**
 * Writes or clears the context tray for `options`'s owning session slot.
 * Resolves to whether storage took the change.
 */
export async function writeSessionContextTray(
  options: Readonly<
    ChatSessionOwner & { project?: string; contextTray: ContextTrayRefs }
  >,
): Promise<boolean> {
  const { contextTray, ...identity } = options;
  if (contextTray.length === 0) {
    return ChatContextTrayStore.clear(identity);
  }
  return ChatContextTrayStore.write({ ...identity, refs: contextTray });
}

/** Everything that identifies one stored chat. */
export type ThreadOwner = {
  project: string;
  person: string;
  workspace: string;
  /** The ID of the chat's session. */
  chat: string;
  /** Which composer and which reply path the chat uses. */
  mode: ChatSessionKind;
};

/**
 * What a chat needs to look the same after a restart. Without a tray, saving
 * leaves the stored tray as it is.
 */
export type ThreadSnapshot = Omit<StoredChatThread, "messages"> & {
  messages: readonly ThreadMessageLike[];
  contextTray?: ContextTrayRefs;
};

/** Raised when a chat could not be stored, or names the wrong composer. */
class ThreadNotSavedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ThreadNotSavedError";
  }
}

function _makeIdentityFromThreadOwner(
  owner: Readonly<ThreadOwner>,
): {
  project: ThreadOwner["project"];
  userId: ThreadOwner["person"];
  workspaceId: ThreadOwner["workspace"];
  sessionId: ThreadOwner["chat"];
} {
  return {
    project: owner.project,
    userId: owner.person,
    workspaceId: owner.workspace,
    sessionId: owner.chat,
  };
}

/** Tells whether the list of chats gives this chat another composer. */
function _isOtherMode(owner: Readonly<ThreadOwner>): boolean {
  const identity = _makeIdentityFromThreadOwner(owner);
  const storedKind = readChatSessionKind(identity, identity.sessionId);
  return storedKind !== undefined && storedKind !== owner.mode;
}

/** Names the stored chat that a session of this browser belongs to. */
export function makeThreadOwnerFromSession(
  options: Readonly<ChatSessionOwner & { sessionKind: ChatSessionKind }>,
): ThreadOwner {
  return {
    project: BROWSER_PROJECT,
    person: options.userId,
    workspace: options.workspaceId,
    chat: options.sessionId,
    mode: options.sessionKind,
  };
}

/**
 * Saves a chat for the owner it names, whoever is signed in and whichever
 * chat is open by the time it is stored. Rejects when a part of it was not
 * stored. That part stays readable while the owner's records are open.
 */
export async function saveThread(
  owner: Readonly<ThreadOwner>,
  snapshot: Readonly<ThreadSnapshot>,
): Promise<void> {
  if (_isOtherMode(owner)) {
    throw new ThreadNotSavedError("The chat uses another composer.");
  }
  const { contextTray, ...thread } = snapshot;
  const identity = _makeIdentityFromThreadOwner(owner);
  const didWrite = await Promise.all([
    ChatThreadStore.writeRecord({ ...identity, ...thread }),
    contextTray === undefined ||
      writeSessionContextTray({ ...identity, contextTray }),
  ]);
  if (!didWrite.every(Boolean)) {
    throw new ThreadNotSavedError("The device did not store the whole chat.");
  }
}

/**
 * Logs that `saveThread` rejected, for callers that cannot tell the person.
 * The log names neither the chat nor its author, because somebody else can be
 * signed in by then.
 */
export function logUnsavedThread(error: unknown): void {
  Logger.error(error, { devMsg: "Saving a chat on this device failed" });
}

/**
 * Returns a stored chat, or undefined when its owner has no such chat.
 * Rejects when the device's storage cannot be read, so a caller can tell the
 * two apart.
 */
export async function restoreThread(
  owner: Readonly<ThreadOwner>,
): Promise<ThreadSnapshot | undefined> {
  const identity = _makeIdentityFromThreadOwner(owner);
  const close = LocalRecordCaches.open(identity);
  try {
    await LocalRecordCaches.load(identity);
    return ChatThreadStore.has(identity) && !_isOtherMode(owner)
      ? {
          ...ChatThreadStore.readRecord(identity),
          contextTray: ChatContextTrayStore.read(identity),
        }
      : undefined;
  } finally {
    close();
  }
}

/** Persists the active session under its owner, bumps generation, cancels. */
export function detachActiveChatSession(
  options: Readonly<{ refs: ChatRuntimeRefs; runtime: LocalRuntime }>,
): void {
  const { refs, runtime } = options;
  const snapshot = refs.activeSessionSnapshotRef.current;
  const owner = getChatSessionOwner(snapshot);
  if (!owner) {
    return;
  }
  // The write starts here, under the outgoing owner.
  saveThread(
    makeThreadOwnerFromSession({
      ...owner,
      sessionKind: snapshot.sessionKind,
    }),
    {
      messages: serializeOwnedSessionMessages({ refs, runtime, owner }),
      pendingClarification: snapshot.pendingClarification,
      pendingCaseTypeDraft: snapshot.pendingCaseTypeDraft,
      contextTray: snapshot.contextTray,
    },
  ).catch(logUnsavedThread);
  refs.activeSessionIdRef.current = undefined;
  refs.activeSessionSnapshotRef.current = EMPTY_ACTIVE_SESSION_SNAPSHOT;
  refs.chatGenerationRef.current += 1;
  refs.lastTurnRef.current = undefined;
  refs.titleMaskRef.current = undefined;
  refs.pendingHostedConsentRef.current.clear();
  runtime.thread.cancelRun();
}

/** Reads the stored thread and context tray for one session slot. */
export function loadChatSessionState(
  options: Readonly<
    ChatSessionOwner & {
      index: ChatSessionIndex;
      pageContext: Parameters<
        typeof makeNewChatThreadMessagesFromPageContext
      >[0]["pageContext"];
      pathname: string;
    }
  >,
): LoadedChatSessionState {
  const identity = {
    workspaceId: options.workspaceId,
    userId: options.userId,
    sessionId: options.sessionId,
  };
  const record = ChatThreadStore.readRecord(identity);
  const sessionKind = options.index.sessions[options.sessionId]?.kind ?? "data";
  const isEmpty = record.messages.length === 0;
  const hasConversation = record.messages.some((message) => {
    return !ChatViewEvent.isInternal(message.metadata);
  });
  return {
    ...record,
    messages: isEmpty
      ? makeNewChatThreadMessagesFromPageContext({
          pageContext: options.pageContext,
          pathname: options.pathname,
        })
      : record.messages,
    sessionKind,
    shouldStartKickoff: !hasConversation && sessionKind === "case-design",
    contextTray: ChatContextTrayStore.read(identity),
  };
}
