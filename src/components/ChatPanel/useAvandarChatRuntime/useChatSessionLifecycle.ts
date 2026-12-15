import { useCallback, useEffect } from "react";
import { CaseDesignKickoff } from "@/components/ChatPanel/CaseDesignKickoff/CaseDesignKickoff";
import { ChatContextTrayStore } from "@/components/ChatPanel/ChatContextTrayStore/ChatContextTrayStore";
import { ChatThreadStore } from "@/components/ChatPanel/ChatThreadStore/ChatThreadStore";
import { requestStoredSessionTitle } from "@/components/ChatPanel/useAvandarChatRuntime/requestStoredSessionTitle";
import { shouldPersistThreadOnRunEnd } from "@/components/ChatPanel/useAvandarChatRuntime/shouldPersistThreadOnRunEnd/shouldPersistThreadOnRunEnd";
import { makeNewChatThreadMessagesFromPageContext } from "@/components/ChatPanel/useChatViewTranscript/makeThreadMessagesFromSnapshot";
import { makeLikeFromThreadMessage } from "@/components/ChatPanel/useChatViewTranscript/threadMessageHelpers";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import type {
  ChatSessionIndex,
  ChatSessionKind,
} from "@/components/ChatPanel/ChatSessionIndex/ChatSessionIndex";
import type { ChatSessionActions } from "@/components/ChatPanel/ChatSessionProvider/useChatSessions";
import type { StoredChatThread } from "@/components/ChatPanel/ChatThreadStore/ChatThreadStore";
import type {
  ChatRuntimeRefs,
  ContextTrayRefs,
} from "@/components/ChatPanel/useAvandarChatRuntime/useChatRuntimeRefs";
import type { ThreadMessageLike, useLocalRuntime } from "@assistant-ui/react";

type LocalRuntime = ReturnType<typeof useLocalRuntime>;
type ChatPanelDispatch = ReturnType<typeof ChatPanelStateManager.useDispatch>;

type SessionStatePersistenceOptions = {
  workspaceId: string;
  userId: string;
  sessionId: string;
  messages: readonly ThreadMessageLike[];
  pendingClarification: StoredChatThread["pendingClarification"];
  pendingCaseTypeDraft: StoredChatThread["pendingCaseTypeDraft"];
  contextTray: ContextTrayRefs;
};

type LoadedSessionState = StoredChatThread & {
  sessionKind: ChatSessionKind;
  shouldStartKickoff: boolean;
  contextTray: ContextTrayRefs;
};

type LoadSessionStateOptions = {
  index: ChatSessionIndex;
  sessionId: string;
  workspaceId: string;
  userId: string;
  pageContext: Parameters<
    typeof makeNewChatThreadMessagesFromPageContext
  >[0]["pageContext"];
  pathname: string;
};

type SessionLifecycleOptions = {
  runtime: LocalRuntime;
  refs: ChatRuntimeRefs;
  workspaceId: Workspace.Id;
  user: User.T | undefined;
  sessions: ChatSessionActions | undefined;
  contextTray: ContextTrayRefs;
  chatPanelDispatch: ChatPanelDispatch;
};

function _persistSessionState(
  options: Readonly<SessionStatePersistenceOptions>,
): void {
  const identity = {
    workspaceId: options.workspaceId,
    userId: options.userId,
    sessionId: options.sessionId,
  };
  ChatThreadStore.writeRecord({
    ...identity,
    messages: options.messages,
    pendingClarification: options.pendingClarification,
    pendingCaseTypeDraft: options.pendingCaseTypeDraft,
  });
  if (options.contextTray.length === 0) {
    ChatContextTrayStore.clear(identity);
    return;
  }
  ChatContextTrayStore.write({ ...identity, refs: options.contextTray });
}

function _appendCaseDesignKickoff(runtime: LocalRuntime): void {
  runtime.thread.append({
    role: "user",
    content: [{ type: "text", text: CaseDesignKickoff.CONTENT }],
    metadata: CaseDesignKickoff.metadata,
  });
}

function _loadSessionState(
  options: Readonly<LoadSessionStateOptions>,
): LoadedSessionState {
  const identity = {
    workspaceId: options.workspaceId,
    userId: options.userId,
    sessionId: options.sessionId,
  };
  const record = ChatThreadStore.readRecord(identity);
  const sessionKind = options.index.sessions[options.sessionId]?.kind ?? "data";
  const isEmpty = record.messages.length === 0;
  return {
    ...record,
    messages: isEmpty
      ? makeNewChatThreadMessagesFromPageContext({
          pageContext: options.pageContext,
          pathname: options.pathname,
        })
      : record.messages,
    sessionKind,
    shouldStartKickoff: isEmpty && sessionKind === "case-design",
    contextTray: ChatContextTrayStore.read(identity),
  };
}

type ApplyLoadedSessionOptions = {
  selectedId: string;
  loaded: LoadedSessionState;
  refs: ChatRuntimeRefs;
  chatPanelDispatch: ChatPanelDispatch;
  runtime: LocalRuntime;
};

function _applyLoadedSession(options: ApplyLoadedSessionOptions): void {
  const { selectedId, loaded, refs, chatPanelDispatch, runtime } = options;
  refs.activeSessionIdRef.current = selectedId;
  refs.activeSessionSnapshotRef.current = {
    sessionId: selectedId,
    contextTray: loaded.contextTray,
    pendingClarification: loaded.pendingClarification,
    pendingCaseTypeDraft: loaded.pendingCaseTypeDraft,
  };
  refs.contextTrayRef.current = loaded.contextTray;
  refs.pendingClarificationRef.current = loaded.pendingClarification;
  refs.pendingCaseTypeDraftRef.current = loaded.pendingCaseTypeDraft;
  refs.sessionKindRef.current = loaded.sessionKind;
  refs.skipNextTrayPersistRef.current = true;
  chatPanelDispatch.setContextTray(loaded.contextTray);
  chatPanelDispatch.setPendingClarification(loaded.pendingClarification);
  chatPanelDispatch.setPendingCaseTypeDraft(loaded.pendingCaseTypeDraft);
  runtime.thread.reset(loaded.messages);
  if (loaded.shouldStartKickoff) {
    _appendCaseDesignKickoff(runtime);
  }
}

function _persistCompletedRunThread(
  refs: ChatRuntimeRefs,
  runtime: LocalRuntime,
): void {
  const currentUser = refs.userRef.current;
  const workspaceId = refs.workspaceIdRef.current;
  const sessionId = refs.activeSessionIdRef.current;
  if (!currentUser || !workspaceId || !sessionId) {
    return;
  }
  const messages = runtime.thread
    .getState()
    .messages.map(makeLikeFromThreadMessage);
  const didWrite = ChatThreadStore.writeRecord({
    workspaceId,
    userId: currentUser.id,
    sessionId,
    messages,
    pendingClarification: refs.pendingClarificationRef.current,
    pendingCaseTypeDraft: refs.pendingCaseTypeDraftRef.current,
  });
  if (didWrite) {
    requestStoredSessionTitle({
      messages,
      mask: refs.titleMaskRef.current,
      sessionId,
      workspaceId,
      sessions: refs.sessionsRef.current,
      ...refs.titleRequestCopyRef.current,
    });
  }
}

type UsePersistContextTrayEffectOptions = {
  refs: ChatRuntimeRefs;
  contextTray: ContextTrayRefs;
  user: User.T | undefined;
  workspaceId: Workspace.Id;
};

function usePersistContextTrayEffect(
  options: UsePersistContextTrayEffectOptions,
): void {
  const { refs, contextTray, user, workspaceId } = options;
  const { activeSessionIdRef, skipNextTrayPersistRef } = refs;
  useEffect(
    function persistContextTray() {
      const sessionId = activeSessionIdRef.current;
      if (!sessionId || !user || !workspaceId) {
        return;
      }
      if (skipNextTrayPersistRef.current) {
        skipNextTrayPersistRef.current = false;
        return;
      }
      const identity = { workspaceId, userId: user.id, sessionId };
      if (contextTray.length === 0) {
        ChatContextTrayStore.clear(identity);
        return;
      }
      ChatContextTrayStore.write({ ...identity, refs: contextTray });
    },
    [
      activeSessionIdRef,
      contextTray,
      skipNextTrayPersistRef,
      user,
      workspaceId,
    ],
  );
}

function usePersistOnRunEndEffect(
  runtime: LocalRuntime,
  refs: ChatRuntimeRefs,
): void {
  const refsRef = refs;
  useEffect(
    function persistCommittedThreadWhenRunEnds() {
      let wasRunning = runtime.thread.getState().isRunning;
      let runStartGeneration = refsRef.chatGenerationRef.current;
      return runtime.thread.subscribe(() => {
        const isRunning = runtime.thread.getState().isRunning;
        if (!wasRunning && isRunning) {
          runStartGeneration = refsRef.chatGenerationRef.current;
        }
        if (
          shouldPersistThreadOnRunEnd({
            wasRunning,
            isRunning,
            runStartGeneration,
            currentGeneration: refsRef.chatGenerationRef.current,
          })
        ) {
          _persistCompletedRunThread(refsRef, runtime);
        }
        wasRunning = isRunning;
      });
    },
    [refsRef, runtime],
  );
}

type LoadSelectedSessionOptions = Readonly<
  Omit<SessionLifecycleOptions, "contextTray"> & {
    persistActiveSession: (sessionId: string) => void;
  }
>;

function _switchSelectedSession(options: LoadSelectedSessionOptions): void {
  const {
    runtime,
    refs,
    workspaceId,
    user,
    sessions,
    chatPanelDispatch,
    persistActiveSession,
  } = options;
  const selectedId = sessions?.index.selectedId;
  if (!selectedId || !user || !workspaceId) {
    return;
  }
  const previousId = refs.activeSessionIdRef.current;
  if (previousId === selectedId) {
    return;
  }
  if (previousId) {
    persistActiveSession(previousId);
  }
  const loaded = _loadSessionState({
    index: sessions.index,
    sessionId: selectedId,
    workspaceId,
    userId: user.id,
    pageContext: refs.pageContextRef.current,
    pathname: refs.pathnameRef.current,
  });
  _applyLoadedSession({ selectedId, loaded, refs, chatPanelDispatch, runtime });
}

function useLoadSelectedSessionEffect(
  options: LoadSelectedSessionOptions,
): void {
  const {
    runtime,
    refs,
    workspaceId,
    user,
    sessions,
    chatPanelDispatch,
    persistActiveSession,
  } = options;
  useEffect(
    function loadSelectedSession() {
      _switchSelectedSession({
        runtime,
        refs,
        workspaceId,
        user,
        sessions,
        chatPanelDispatch,
        persistActiveSession,
      });
    },
    [
      chatPanelDispatch,
      persistActiveSession,
      refs,
      runtime,
      sessions,
      user,
      workspaceId,
    ],
  );
}

/**
 * Manages switching sessions, persisting the context tray, and saving threads
 * plus requesting titles whenever a chat run completes.
 */
export function useChatSessionLifecycle(
  options: Readonly<SessionLifecycleOptions>,
): void {
  const { runtime, refs, workspaceId, user, sessions, chatPanelDispatch } =
    options;
  const persistActiveSession = useCallback(
    (sessionId: string) => {
      if (!user || !workspaceId) {
        return;
      }
      const snapshot = refs.activeSessionSnapshotRef.current;
      _persistSessionState({
        workspaceId,
        userId: user.id,
        sessionId,
        messages: runtime.thread
          .getState()
          .messages.map(makeLikeFromThreadMessage),
        pendingClarification: snapshot.pendingClarification,
        pendingCaseTypeDraft: snapshot.pendingCaseTypeDraft,
        contextTray: snapshot.contextTray,
      });
      refs.chatGenerationRef.current += 1;
      refs.lastTurnRef.current = undefined;
      runtime.thread.cancelRun();
    },
    [refs, runtime, user, workspaceId],
  );

  useLoadSelectedSessionEffect({
    runtime,
    refs,
    workspaceId,
    user,
    sessions,
    chatPanelDispatch,
    persistActiveSession,
  });
  usePersistContextTrayEffect({
    refs,
    contextTray: options.contextTray,
    user,
    workspaceId,
  });
  usePersistOnRunEndEffect(runtime, refs);
}
