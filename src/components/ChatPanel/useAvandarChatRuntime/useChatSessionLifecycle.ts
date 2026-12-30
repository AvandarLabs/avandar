import { useEffect } from "react";
import { CaseDesignKickoff } from "@/components/ChatPanel/CaseDesignKickoff/CaseDesignKickoff";
import { ChatThreadStore } from "@/components/ChatPanel/ChatThreadStore/ChatThreadStore";
import { ChatViewEvent } from "@/components/ChatPanel/ChatViewEvent/ChatViewEvent";
import {
  detachActiveChatSession,
  EMPTY_ACTIVE_SESSION_SNAPSHOT,
  getChatSessionOwner,
  isSameChatSessionOwner,
  loadChatSessionState,
  serializeOwnedSessionMessages,
  writeSessionContextTray,
  type ChatSessionOwner,
} from "@/components/ChatPanel/useAvandarChatRuntime/chatSessionLifecycleHelpers";
import { getTriggeringActionKindFromMessages } from "@/components/ChatPanel/useAvandarChatRuntime/getTriggeringActionKindFromMessages";
import { PendingHostedConsent } from "@/components/ChatPanel/useAvandarChatRuntime/PendingHostedConsent";
import { requestStoredSessionTitle } from "@/components/ChatPanel/useAvandarChatRuntime/requestStoredSessionTitle";
import { shouldPersistThreadOnRunEnd } from "@/components/ChatPanel/useAvandarChatRuntime/shouldPersistThreadOnRunEnd/shouldPersistThreadOnRunEnd";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import type { ChatSessionKind } from "@/components/ChatPanel/ChatSessionIndex/ChatSessionIndex";
import type { ChatSessionActions } from "@/components/ChatPanel/ChatSessionProvider/useChatSessions";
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
  if (options.sessionKind !== undefined) {
    refs.sessionKindRef.current = options.sessionKind;
  }
  refs.skipNextTrayPersistRef.current = true;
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
      contextTray: loaded.contextTray,
      pendingClarification: loaded.pendingClarification,
      pendingCaseTypeDraft: loaded.pendingCaseTypeDraft,
    },
    messages: loaded.messages,
    sessionKind: loaded.sessionKind,
    shouldStartKickoff: loaded.shouldStartKickoff,
  });
}

function _getCurrentMatchingOwner(
  refs: ChatRuntimeRefs,
): ChatSessionOwner | undefined {
  const owner = getChatSessionOwner(refs.activeSessionSnapshotRef.current);
  const matchesCurrentRefs =
    owner !== undefined &&
    owner.workspaceId === refs.workspaceIdRef.current &&
    owner.userId === refs.userRef.current?.id &&
    owner.sessionId === refs.activeSessionIdRef.current;
  return matchesCurrentRefs ? owner : undefined;
}

/**
 * Whether the running reply opens the case type wizard. Its hidden kickoff
 * is not saved mid-run, because an empty saved chat starts the wizard again.
 */
function _isKickoffRun(runtime: LocalRuntime): boolean {
  const trigger = runtime.thread.getState().messages.findLast((message) => {
    return message.role === "user" && !ChatViewEvent.isViewChange(message);
  });
  return CaseDesignKickoff.isInternal(trigger?.metadata);
}

function _persistActionRunStart(
  options: Readonly<{ refs: ChatRuntimeRefs; runtime: LocalRuntime }>,
): void {
  const { refs, runtime } = options;
  const owner = _getCurrentMatchingOwner(refs);
  if (owner) {
    const actionKind = getTriggeringActionKindFromMessages(
      runtime.thread.getState().messages,
    );
    if (actionKind) {
      if (actionKind === "consumes-card") {
        refs.pendingClarificationRef.current = undefined;
        refs.activeSessionSnapshotRef.current = {
          ...refs.activeSessionSnapshotRef.current,
          pendingClarification: undefined,
        };
      }
      ChatThreadStore.writeRecord({
        ...owner,
        messages: serializeOwnedSessionMessages({ refs, runtime, owner }),
        pendingClarification: refs.pendingClarificationRef.current,
        pendingCaseTypeDraft: refs.pendingCaseTypeDraftRef.current,
      });
    }
  }
}

function _persistCompletedRunThread(
  options: Readonly<{
    refs: ChatRuntimeRefs;
    runtime: LocalRuntime;
    runStartOwner: ChatSessionOwner | undefined;
  }>,
): void {
  const { refs, runtime, runStartOwner } = options;
  const owner = _getCurrentMatchingOwner(refs);
  if (
    !owner ||
    !isSameChatSessionOwner({ left: owner, right: runStartOwner })
  ) {
    return;
  }
  const messages = serializeOwnedSessionMessages({ refs, runtime, owner });
  const didWrite = ChatThreadStore.writeRecord({
    ...owner,
    messages,
    pendingClarification: refs.pendingClarificationRef.current,
    pendingCaseTypeDraft: refs.pendingCaseTypeDraftRef.current,
  });
  PendingHostedConsent.prune({
    pending: refs.pendingHostedConsentRef.current,
    messages: runtime.thread.getState().messages,
    scope: { ...owner, generation: refs.chatGenerationRef.current },
  });
  if (didWrite) {
    requestStoredSessionTitle({
      messages,
      mask: refs.titleMaskRef.current,
      sessionId: owner.sessionId,
      workspaceId: owner.workspaceId,
      sessions: refs.sessionsRef.current,
      ...refs.titleRequestCopyRef.current,
    });
  }
}

function _switchSelectedSession(
  options: Readonly<Omit<SessionLifecycleOptions, "contextTray">>,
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
      writeSessionContextTray({ ...owner, contextTray });
    },
    [contextTray, refs, user, workspaceId],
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
          _persistActionRunStart({ refs, runtime });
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

function usePersistRunningThreadOnPageHideEffect(options: {
  runtime: LocalRuntime;
  refs: ChatRuntimeRefs;
}): void {
  const { runtime, refs } = options;
  useEffect(
    function persistRunningThreadOnPageHide() {
      const onPageHide = (): void => {
        if (runtime.thread.getState().isRunning && !_isKickoffRun(runtime)) {
          const owner = _getCurrentMatchingOwner(refs);
          if (owner) {
            ChatThreadStore.writeRecord({
              ...owner,
              messages: serializeOwnedSessionMessages({ refs, runtime, owner }),
              pendingClarification: refs.pendingClarificationRef.current,
              pendingCaseTypeDraft: refs.pendingCaseTypeDraftRef.current,
            });
          }
        }
      };
      window.addEventListener("pagehide", onPageHide);
      return () => {
        window.removeEventListener("pagehide", onPageHide);
      };
    },
    [refs, runtime],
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
  usePersistOnRunEndEffect({ runtime, refs });
  usePersistRunningThreadOnPageHideEffect({ runtime, refs });
}
