import { useEffect, useState } from "react";
import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext";
import type { ChatResponse } from "$/models/chat/ChatResponse/ChatResponse";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ChatContextTrayStore } from "@/components/ChatPanel/ChatContextTrayStore/ChatContextTrayStore";
import type { ChatSessionKind } from "@/components/ChatPanel/ChatSessionIndex/ChatSessionIndex";
import type { ChatSessionActions } from "@/components/ChatPanel/ChatSessionProvider/useChatSessions";
import type {
  StoredChatCards,
  StoredChatThread,
} from "@/components/ChatPanel/ChatThreadStore/ChatThreadStore";
import type { ChatRuntimeCopy } from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
import type { PendingHostedConsentEntry } from "@/components/ChatPanel/useAvandarChatRuntime/PendingHostedConsent";
import type { TitleRequestCopy } from "@/components/ChatPanel/useAvandarChatRuntime/useChatRuntimeCopy";
import type { ActivePlugin } from "@/lib/plugins/getActivePluginsFromLoadablePlugins/getActivePluginsFromLoadablePlugins";
import type { DashboardEditorAppState } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import type { useSqlToStructuredQuery } from "@/views/DataExplorerApp/QueryForm/useSqlToStructuredQuery";
import type { MutableRefObject } from "react";

/** Attached gadget references persisted by `ChatContextTrayStore`. */
export type ContextTrayRefs = Parameters<
  typeof ChatContextTrayStore.write
>[0]["refs"];

/**
 * Snapshot of the currently selected chat session and its tray and pending UI
 * state, read by `useChatSessionLifecycle` on session switches to persist its
 * tray and pending fields.
 */
export type ActiveSessionSnapshot = {
  workspaceId: string | undefined;
  userId: string | undefined;
  sessionId: string | undefined;
  /** Which composer the session uses. Its stored chat names it as well. */
  sessionKind: ChatSessionKind;
  contextTray: ContextTrayRefs;
  pendingClarification: StoredChatThread["pendingClarification"];
  pendingCaseTypeDraft: StoredChatThread["pendingCaseTypeDraft"];
};

/**
 * Per-render values passed into `useChatRuntimeRefs` from
 * `useAvandarChatRuntime` to keep async adapter refs current.
 */
export type ChatRuntimeDependencies = {
  workspace: Workspace.T;
  user: User.T | undefined;
  pageContext: ChatPageContext.T;
  pathname: string;
  dashboardEditorState: DashboardEditorAppState;
  parseSql: ReturnType<typeof useSqlToStructuredQuery>["parseSql"];
  contextTray: ContextTrayRefs;
  pendingClarification: StoredChatThread["pendingClarification"];
  pendingCaseTypeDraft: StoredChatThread["pendingCaseTypeDraft"];
  sessions: ChatSessionActions | undefined;
  activePlugins: readonly ActivePlugin[];
  copy: ChatRuntimeCopy;
  titleRequestCopy: TitleRequestCopy;
};

/**
 * Stable ref container returned by `useChatRuntimeRefs` so the chat model
 * adapter and `useChatSessionLifecycle` read fresh render state without
 * recreating.
 */
export type ChatRuntimeRefs = {
  pageContextRef: MutableRefObject<ChatPageContext.T>;
  pathnameRef: MutableRefObject<string>;
  dashboardEditorStateRef: MutableRefObject<DashboardEditorAppState>;
  parseSqlRef: MutableRefObject<
    ReturnType<typeof useSqlToStructuredQuery>["parseSql"]
  >;
  userRef: MutableRefObject<User.T | undefined>;
  contextTrayRef: MutableRefObject<ContextTrayRefs>;
  pendingClarificationRef: MutableRefObject<
    StoredChatThread["pendingClarification"]
  >;
  pendingCaseTypeDraftRef: MutableRefObject<
    StoredChatThread["pendingCaseTypeDraft"]
  >;
  /**
   * The open chat's cards as they were loaded, or as they were when they last
   * changed in the panel. A later change is stored only over these.
   */
  storedCardsRef: MutableRefObject<StoredChatCards>;
  sessionsRef: MutableRefObject<ChatSessionActions | undefined>;
  sessionKindRef: MutableRefObject<ChatSessionKind>;
  titleMaskRef: MutableRefObject<((text: string) => string) | undefined>;
  titleRequestCopyRef: MutableRefObject<TitleRequestCopy>;
  activeSessionIdRef: MutableRefObject<string | undefined>;
  activeSessionSnapshotRef: MutableRefObject<ActiveSessionSnapshot>;
  activePluginsRef: MutableRefObject<readonly ActivePlugin[]>;
  skipNextTrayPersistRef: MutableRefObject<boolean>;
  workspaceIdRef: MutableRefObject<Workspace.Id>;
  workspaceRef: MutableRefObject<Workspace.T>;
  chatGenerationRef: MutableRefObject<number>;
  pendingHostedConsentRef: MutableRefObject<
    Map<string, PendingHostedConsentEntry>
  >;
  copyRef: MutableRefObject<ChatRuntimeCopy>;
  lastTurnRef: MutableRefObject<
    { messagesKey: string; response: ChatResponse.T } | undefined
  >;
};

function _createInitialRefs(
  deps: Readonly<ChatRuntimeDependencies>,
): ChatRuntimeRefs {
  return {
    pageContextRef: { current: deps.pageContext },
    pathnameRef: { current: deps.pathname },
    dashboardEditorStateRef: { current: deps.dashboardEditorState },
    parseSqlRef: { current: deps.parseSql },
    userRef: { current: deps.user },
    contextTrayRef: { current: deps.contextTray },
    pendingClarificationRef: { current: deps.pendingClarification },
    pendingCaseTypeDraftRef: { current: deps.pendingCaseTypeDraft },
    storedCardsRef: { current: {} },
    sessionsRef: { current: deps.sessions },
    sessionKindRef: { current: "data" },
    titleMaskRef: { current: undefined },
    titleRequestCopyRef: { current: deps.titleRequestCopy },
    activeSessionIdRef: { current: undefined },
    activeSessionSnapshotRef: {
      current: {
        workspaceId: undefined,
        userId: undefined,
        sessionId: undefined,
        sessionKind: "data",
        contextTray: deps.contextTray,
        pendingClarification: deps.pendingClarification,
        pendingCaseTypeDraft: deps.pendingCaseTypeDraft,
      },
    },
    activePluginsRef: { current: deps.activePlugins },
    skipNextTrayPersistRef: { current: false },
    workspaceIdRef: { current: deps.workspace.id },
    workspaceRef: { current: deps.workspace },
    chatGenerationRef: { current: 0 },
    pendingHostedConsentRef: { current: new Map() },
    copyRef: { current: deps.copy },
    lastTurnRef: { current: undefined },
  };
}

function _syncRefs({
  refs,
  deps,
}: {
  refs: ChatRuntimeRefs;
  deps: Readonly<ChatRuntimeDependencies>;
}): void {
  refs.pageContextRef.current = deps.pageContext;
  refs.pathnameRef.current = deps.pathname;
  refs.dashboardEditorStateRef.current = deps.dashboardEditorState;
  refs.parseSqlRef.current = deps.parseSql;
  refs.userRef.current = deps.user;
  refs.sessionsRef.current = deps.sessions;
  const activeSnapshot = refs.activeSessionSnapshotRef.current;
  const selectedId = deps.sessions?.index.selectedId;
  const isSameActiveSession =
    activeSnapshot.sessionId === undefined
      ? selectedId === undefined
      : activeSnapshot.sessionId === selectedId &&
        activeSnapshot.workspaceId === deps.workspace.id &&
        activeSnapshot.userId === deps.user?.id;
  if (isSameActiveSession) {
    refs.contextTrayRef.current = deps.contextTray;
    refs.pendingClarificationRef.current = deps.pendingClarification;
    refs.pendingCaseTypeDraftRef.current = deps.pendingCaseTypeDraft;
    refs.activeSessionSnapshotRef.current = {
      workspaceId: activeSnapshot.workspaceId,
      userId: activeSnapshot.userId,
      sessionId: activeSnapshot.sessionId,
      sessionKind: activeSnapshot.sessionKind,
      contextTray: deps.contextTray,
      pendingClarification: deps.pendingClarification,
      pendingCaseTypeDraft: deps.pendingCaseTypeDraft,
    };
  }
  refs.sessionKindRef.current =
    deps.sessions?.index.sessions[deps.sessions.index.selectedId]?.kind ??
    "data";
  refs.activePluginsRef.current = deps.activePlugins;
  refs.workspaceIdRef.current = deps.workspace.id;
  refs.workspaceRef.current = deps.workspace;
  refs.titleRequestCopyRef.current = deps.titleRequestCopy;
  refs.copyRef.current = deps.copy;
}

/**
 * Keeps a single stable container of refs in sync with React state so the model
 * adapter reads fresh values inside `run()` without recreating the runtime.
 */
export function useChatRuntimeRefs(
  deps: Readonly<ChatRuntimeDependencies>,
): ChatRuntimeRefs {
  const [refs] = useState<ChatRuntimeRefs>(() => {
    return _createInitialRefs(deps);
  });

  useEffect(() => {
    _syncRefs({ refs, deps });
  });

  return refs;
}
