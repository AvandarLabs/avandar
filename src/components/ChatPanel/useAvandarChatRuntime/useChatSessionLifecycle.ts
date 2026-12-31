import { useEffect } from "react";
import { CaseDesignKickoff } from "@/components/ChatPanel/CaseDesignKickoff/CaseDesignKickoff";
import { ChatThreadStore } from "@/components/ChatPanel/ChatThreadStore/ChatThreadStore";
import {
  detachActiveChatSession,
  EMPTY_ACTIVE_SESSION_SNAPSHOT,
  getChatSessionOwner,
  isSameChatSessionOwner,
  loadChatSessionState,
  logUnsavedThread,
  makeThreadOwnerFromSession,
  saveThread,
  serializeOwnedSessionMessages,
  writeSessionContextTray,
  type ChatSessionOwner,
} from "@/components/ChatPanel/useAvandarChatRuntime/chatSessionLifecycleHelpers";
import { PendingHostedConsent } from "@/components/ChatPanel/useAvandarChatRuntime/PendingHostedConsent";
import { requestStoredSessionTitle } from "@/components/ChatPanel/useAvandarChatRuntime/requestStoredSessionTitle";
import { shouldPersistThreadOnRunEnd } from "@/components/ChatPanel/useAvandarChatRuntime/shouldPersistThreadOnRunEnd/shouldPersistThreadOnRunEnd";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import type { ChatSessionKind } from "@/components/ChatPanel/ChatSessionIndex/ChatSessionIndex";
import type { ChatSessionActions } from "@/components/ChatPanel/ChatSessionProvider/useChatSessions";
import type { StoredChatCards } from "@/components/ChatPanel/ChatThreadStore/ChatThreadStore";
import type {
  ActiveSessionSnapshot,
  ChatRuntimeRefs,
  ContextTrayRefs,
} from "@/components/ChatPanel/useAvandarChatRuntime/useChatRuntimeRefs";
import type { ThreadMessageLike, useLocalRuntime } from "@assistant-ui/react";

type LocalRuntime = ReturnType<typeof useLocalRuntime>;
type ChatPanelDispatch = ReturnType<typeof ChatPanelStateManager.useDispatch>;

type SessionLifecycleOptions = {
  runtime: LocalRuntime;
  refs: ChatRuntimeRefs;
  workspaceId: Workspace.Id;
  user: User.T | undefined;
  sessions: ChatSessionActions | undefined;
  contextTray: ContextTrayRefs;
  /** The cards that the panel shows. */
  cards: StoredChatCards;
  chatPanelDispatch: ChatPanelDispatch;
};

type SyncSessionPanelOptions = {
  refs: ChatRuntimeRefs;
  chatPanelDispatch: ChatPanelDispatch;
  runtime: LocalRuntime;
  snapshot: ActiveSessionSnapshot;
  messages: readonly ThreadMessageLike[];
  sessionKind?: ChatSessionKind;
  shouldResetThread?: boolean;
  shouldStartKickoff?: boolean;
};

function _syncSessionPanel(options: Readonly<SyncSessionPanelOptions>): void {
  const { refs, chatPanelDispatch, runtime, snapshot } = options;
  refs.activeSessionIdRef.current = snapshot.sessionId;
  refs.activeSessionSnapshotRef.current = snapshot;
  refs.contextTrayRef.current = snapshot.contextTray;
  refs.pendingClarificationRef.current = snapshot.pendingClarification;
  refs.pendingCaseTypeDraftRef.current = snapshot.pendingCaseTypeDraft;
  refs.storedCardsRef.current = {
    pendingClarification: snapshot.pendingClarification,
    pendingCaseTypeDraft: snapshot.pendingCaseTypeDraft,
  };
  if (options.sessionKind !== undefined) {
    refs.sessionKindRef.current = options.sessionKind;
  }
  refs.skipNextTrayPersistRef.current = true;
  chatPanelDispatch.setOpenChat(getChatSessionOwner(snapshot));
  chatPanelDispatch.setContextTray(snapshot.contextTray);
  chatPanelDispatch.setPendingClarification(snapshot.pendingClarification);
  chatPanelDispatch.setPendingCaseTypeDraft(snapshot.pendingCaseTypeDraft);
  if (options.shouldResetThread ?? true) {
    runtime.thread.reset(options.messages);
  }
  if (options.shouldStartKickoff) {
    const generation = refs.chatGenerationRef.current;
    // Wait until the mount has survived effect replay before starting a run.
    queueMicrotask(() => {
      if (refs.chatGenerationRef.current !== generation) {
        return;
      }
      runtime.thread.append({
        role: "user",
        content: [{ type: "text", text: CaseDesignKickoff.CONTENT }],
        metadata: CaseDesignKickoff.metadata,
      });
    });
  }
}

type LoadAndApplySessionOptions = {
  owner: ChatSessionOwner;
  sessions: ChatSessionActions;
  refs: ChatRuntimeRefs;
  chatPanelDispatch: ChatPanelDispatch;
  runtime: LocalRuntime;
};

function _loadAndApplySession(
  options: Readonly<LoadAndApplySessionOptions>,
): void {
  const { owner, sessions, refs, chatPanelDispatch, runtime } = options;
  const loaded = loadChatSessionState({
    ...owner,
    index: sessions.index,
    pageContext: refs.pageContextRef.current,
    pathname: refs.pathnameRef.current,
  });
  _syncSessionPanel({
    refs,
    chatPanelDispatch,
    runtime,
    snapshot: {
      ...owner,
      sessionKind: loaded.sessionKind,
      contextTray: loaded.contextTray,
      pendingClarification: loaded.pendingClarification,
      pendingCaseTypeDraft: loaded.pendingCaseTypeDraft,
    },
    messages: loaded.messages,
    sessionKind: loaded.sessionKind,
    shouldStartKickoff: loaded.shouldStartKickoff,
  });
}

/** Returns the open chat's owner if the run that ended started in it. */
function _getFinishedRunOwner(
  options: Readonly<{
    refs: ChatRuntimeRefs;
    runStartOwner: ChatSessionOwner | undefined;
  }>,
): ChatSessionOwner | undefined {
  const { refs, runStartOwner } = options;
  const owner = getChatSessionOwner(refs.activeSessionSnapshotRef.current);
  const matchesCurrentRefs =
    owner !== undefined &&
    owner.workspaceId === refs.workspaceIdRef.current &&
    owner.userId === refs.userRef.current?.id &&
    owner.sessionId === refs.activeSessionIdRef.current;
  return matchesCurrentRefs &&
    isSameChatSessionOwner({ left: owner, right: runStartOwner })
    ? owner
    : undefined;
}

function _persistCompletedRunThread(
  options: Readonly<{
    refs: ChatRuntimeRefs;
    runtime: LocalRuntime;
    runStartOwner: ChatSessionOwner | undefined;
  }>,
): void {
  const { refs, runtime, runStartOwner } = options;
  const owner = _getFinishedRunOwner({ refs, runStartOwner });
  if (!owner) {
    return;
  }
  const messages = serializeOwnedSessionMessages({ refs, runtime, owner });
  const titleRequest = {
    messages,
    mask: refs.titleMaskRef.current,
    sessionId: owner.sessionId,
    workspaceId: owner.workspaceId,
    sessions: refs.sessionsRef.current,
    ...refs.titleRequestCopyRef.current,
  };
  // A chat that was not stored gets no title.
  saveThread(
    makeThreadOwnerFromSession({
      ...owner,
      sessionKind: refs.activeSessionSnapshotRef.current.sessionKind,
    }),
    {
      messages,
      pendingClarification: refs.pendingClarificationRef.current,
      pendingCaseTypeDraft: refs.pendingCaseTypeDraftRef.current,
    },
  ).then(() => {
    requestStoredSessionTitle(titleRequest);
  }, logUnsavedThread);
  PendingHostedConsent.prune({
    pending: refs.pendingHostedConsentRef.current,
    messages: runtime.thread.getState().messages,
    scope: { ...owner, generation: refs.chatGenerationRef.current },
  });
}

function _switchSelectedSession(
  options: Readonly<Omit<SessionLifecycleOptions, "contextTray" | "cards">>,
): void {
  const { runtime, refs, workspaceId, user, sessions, chatPanelDispatch } =
    options;
  const previousOwner = getChatSessionOwner(
    refs.activeSessionSnapshotRef.current,
  );
  const selectedId = sessions?.index.selectedId;
  const nextOwner =
    selectedId && user && workspaceId && sessions
      ? { workspaceId, userId: user.id, sessionId: selectedId }
      : undefined;
  if (isSameChatSessionOwner({ left: previousOwner, right: nextOwner })) {
    return;
  }
  if (!nextOwner) {
    if (previousOwner) {
      detachActiveChatSession({ refs, runtime });
    }
    _syncSessionPanel({
      refs,
      chatPanelDispatch,
      runtime,
      snapshot: EMPTY_ACTIVE_SESSION_SNAPSHOT,
      messages: [],
      shouldResetThread: previousOwner !== undefined,
    });
    return;
  }
  if (previousOwner) {
    detachActiveChatSession({ refs, runtime });
  }
  _loadAndApplySession({
    owner: nextOwner,
    sessions: sessions!,
    refs,
    chatPanelDispatch,
    runtime,
  });
}

function usePersistContextTrayEffect(options: {
  refs: ChatRuntimeRefs;
  contextTray: ContextTrayRefs;
  user: User.T | undefined;
  workspaceId: Workspace.Id;
}): void {
  const { refs, contextTray, user, workspaceId } = options;
  useEffect(
    function persistContextTray() {
      const owner = getChatSessionOwner(refs.activeSessionSnapshotRef.current);
      if (
        !owner ||
        !user ||
        !workspaceId ||
        owner.workspaceId !== workspaceId ||
        owner.userId !== user.id ||
        owner.sessionId !== refs.activeSessionIdRef.current
      ) {
        return;
      }
      if (refs.skipNextTrayPersistRef.current) {
        refs.skipNextTrayPersistRef.current = false;
        return;
      }
      void writeSessionContextTray({ ...owner, contextTray });
    },
    [contextTray, refs, user, workspaceId],
  );
}

/**
 * Stores a card as soon as it changes in the panel. The thread is otherwise
 * saved when a run ends, before React has rendered the cards of its reply,
 * and when the chat is left.
 */
function usePersistCardsEffect(options: {
  refs: ChatRuntimeRefs;
  cards: StoredChatCards;
}): void {
  const { refs, cards } = options;
  const { pendingClarification, pendingCaseTypeDraft } = cards;
  useEffect(
    function persistChangedCards() {
      const snapshot = refs.activeSessionSnapshotRef.current;
      const owner = getChatSessionOwner(snapshot);
      // While a chat opens, the panel still holds the cards of the chat that
      // was open before.
      if (
        !owner ||
        snapshot.pendingClarification !== pendingClarification ||
        snapshot.pendingCaseTypeDraft !== pendingCaseTypeDraft
      ) {
        return;
      }
      const from = refs.storedCardsRef.current;
      const to = { pendingClarification, pendingCaseTypeDraft };
      refs.storedCardsRef.current = to;
      void ChatThreadStore.replaceCards({ ...owner, from, to });
    },
    [pendingCaseTypeDraft, pendingClarification, refs],
  );
}

function usePersistOnRunEndEffect(options: {
  runtime: LocalRuntime;
  refs: ChatRuntimeRefs;
}): void {
  const { runtime, refs } = options;
  useEffect(
    function persistCommittedThreadWhenRunEnds() {
      let wasRunning = runtime.thread.getState().isRunning;
      let runStartGeneration = refs.chatGenerationRef.current;
      let runStartOwner = getChatSessionOwner(
        refs.activeSessionSnapshotRef.current,
      );
      return runtime.thread.subscribe(() => {
        const isRunning = runtime.thread.getState().isRunning;
        if (!wasRunning && isRunning) {
          runStartGeneration = refs.chatGenerationRef.current;
          runStartOwner = getChatSessionOwner(
            refs.activeSessionSnapshotRef.current,
          );
        }
        if (
          shouldPersistThreadOnRunEnd({
            wasRunning,
            isRunning,
            runStartGeneration,
            currentGeneration: refs.chatGenerationRef.current,
          })
        ) {
          _persistCompletedRunThread({ refs, runtime, runStartOwner });
        }
        wasRunning = isRunning;
      });
    },
    [refs, runtime],
  );
}

/**
 * Manages switching sessions, persisting the context tray and the pending
 * cards, and saving threads plus requesting titles whenever a chat run
 * completes.
 */
export function useChatSessionLifecycle(
  options: Readonly<SessionLifecycleOptions>,
): void {
  const { runtime, refs, workspaceId, user, sessions, chatPanelDispatch } =
    options;
  useEffect(
    function loadSelectedSession() {
      _switchSelectedSession({
        runtime,
        refs,
        workspaceId,
        user,
        sessions,
        chatPanelDispatch,
      });
    },
    [chatPanelDispatch, refs, runtime, sessions, user, workspaceId],
  );
  useEffect(
    function detachSessionOnUnmount() {
      return () => {
        detachActiveChatSession({ refs, runtime });
      };
    },
    [refs, runtime],
  );
  usePersistContextTrayEffect({
    refs,
    contextTray: options.contextTray,
    user,
    workspaceId,
  });
  usePersistCardsEffect({ refs, cards: options.cards });
  usePersistOnRunEndEffect({ runtime, refs });
}
