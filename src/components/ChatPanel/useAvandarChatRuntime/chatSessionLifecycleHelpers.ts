/** Persistence and owner helpers shared by `useChatSessionLifecycle`. */
import { ChatContextTrayStore } from "@/components/ChatPanel/ChatContextTrayStore/ChatContextTrayStore";
import { ChatThreadStore } from "@/components/ChatPanel/ChatThreadStore/ChatThreadStore";
import { ChatViewEvent } from "@/components/ChatPanel/ChatViewEvent/ChatViewEvent";
import { PendingHostedConsent } from "@/components/ChatPanel/useAvandarChatRuntime/PendingHostedConsent";
import { makeNewChatThreadMessagesFromPageContext } from "@/components/ChatPanel/useChatViewTranscript/makeThreadMessagesFromSnapshot";
import { makeLikeFromThreadMessage } from "@/components/ChatPanel/useChatViewTranscript/threadMessageHelpers/threadMessageHelpers";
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

/** Writes or clears the context tray for `options`'s owning session slot. */
export function writeSessionContextTray(
  options: Readonly<ChatSessionOwner & { contextTray: ContextTrayRefs }>,
): void {
  const identity = {
    workspaceId: options.workspaceId,
    userId: options.userId,
    sessionId: options.sessionId,
  };
  if (options.contextTray.length === 0) {
    ChatContextTrayStore.clear(identity);
    return;
  }
  ChatContextTrayStore.write({ ...identity, refs: options.contextTray });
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
  ChatThreadStore.writeRecord({
    ...owner,
    messages: serializeOwnedSessionMessages({ refs, runtime, owner }),
    pendingClarification: snapshot.pendingClarification,
    pendingCaseTypeDraft: snapshot.pendingCaseTypeDraft,
  });
  writeSessionContextTray({ ...owner, contextTray: snapshot.contextTray });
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
