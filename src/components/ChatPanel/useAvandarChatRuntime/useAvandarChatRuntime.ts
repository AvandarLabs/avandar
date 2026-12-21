import { useLocalRuntime } from "@assistant-ui/react";
import { useRouterState } from "@tanstack/react-router";
import { useCallback, useContext, useMemo, useState } from "react";
import { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import { useChatSessions } from "@/components/ChatPanel/ChatSessionProvider/useChatSessions";
import { ChatThreadStore } from "@/components/ChatPanel/ChatThreadStore/ChatThreadStore";
import { createChatModelAdapter } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/createChatModelAdapter";
import { useChatRuntimeCopy } from "@/components/ChatPanel/useAvandarChatRuntime/useChatRuntimeCopy";
import {
  useChatRuntimeRefs,
  type ChatRuntimeDependencies,
} from "@/components/ChatPanel/useAvandarChatRuntime/useChatRuntimeRefs";
import { useChatSessionLifecycle } from "@/components/ChatPanel/useAvandarChatRuntime/useChatSessionLifecycle";
import { useChatPageContext } from "@/components/ChatPanel/useChatPageContext";
import { makeNewChatThreadMessagesFromPageContext } from "@/components/ChatPanel/useChatViewTranscript/makeThreadMessagesFromSnapshot";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { ActivePluginsContext } from "@/lib/plugins/PluginHost/ActivePluginsContext";
import { useDashboardEditBridge } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridgeContext";
import { DashboardEditorStateManager } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import { DataExplorerStateManager } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerStateManager";
import { useSqlToStructuredQuery } from "@/views/DataExplorerApp/QueryForm/useSqlToStructuredQuery";
import type { ChatModelAdapter } from "@assistant-ui/react";

function useInitialThreadMessages(deps: Readonly<ChatRuntimeDependencies>) {
  const [initialMessages] = useState(() => {
    const selectedId = deps.sessions?.index.selectedId;
    if (!deps.user || !deps.workspace.id || !selectedId) {
      return [];
    }
    const record = ChatThreadStore.readRecord({
      workspaceId: deps.workspace.id,
      userId: deps.user.id,
      sessionId: selectedId,
    });
    return record.messages.length > 0
      ? record.messages
      : makeNewChatThreadMessagesFromPageContext({
          pageContext: deps.pageContext,
          pathname: deps.pathname,
        });
  });
  return initialMessages;
}

function useChatRuntimeDependencies(): ChatRuntimeDependencies {
  const workspace = useCurrentWorkspace();
  const user = useCurrentUser();
  const pageContext = useChatPageContext();
  const pathname = useRouterState({
    select: (state) => {
      return state.location.pathname;
    },
  });
  const dashboardEditorState = DashboardEditorStateManager.useState();
  const { contextTray, pendingClarification, pendingCaseTypeDraft } =
    ChatPanelStateManager.useState();
  const sessions = useChatSessions();
  const { parseSql } = useSqlToStructuredQuery();
  const { copy, titleRequestCopy } = useChatRuntimeCopy();
  const activePlugins = useContext(ActivePluginsContext);
  return {
    workspace,
    user,
    pageContext,
    pathname,
    dashboardEditorState,
    parseSql,
    contextTray,
    pendingClarification,
    pendingCaseTypeDraft,
    sessions,
    activePlugins,
    copy,
    titleRequestCopy,
  };
}

/**
 * The Assistant UI runtime for the Avandar chat panel.
 *
 * On every user turn it serializes the thread into our `ChatClientMessage.T`
 * shape, posts to the `chat/:workspaceId/messages` edge function along with
 * the current page context, and renders the assistant reply. If the model
 * called `generateSql`, the SQL and prompt are pushed into
 * `DataExplorerStateManager`, which causes the Explorer to re-run the query
 * automatically through the existing `useDataQuery` pipeline.
 *
 * Returns the local runtime plus `startNewChat`, which adds and selects an
 * empty data session.
 */
export function useAvandarChatRuntime(): {
  runtime: ReturnType<typeof useLocalRuntime>;
  startNewChat: () => void;
} {
  const dataExplorerDispatch = DataExplorerStateManager.useDispatch();
  const dashboardEditorDispatch = DashboardEditorStateManager.useDispatch();
  const dashboardEditBridge = useDashboardEditBridge();
  const chatPanelDispatch = ChatPanelStateManager.useDispatch();
  const deps = useChatRuntimeDependencies();
  const refs = useChatRuntimeRefs(deps);
  const initialMessages = useInitialThreadMessages(deps);

  const adapter: ChatModelAdapter = useMemo(() => {
    return createChatModelAdapter({
      ...refs,
      dataExplorerDispatch,
      dashboardEditorDispatch,
      dashboardEditBridge,
      chatPanelDispatch,
    });
  }, [
    chatPanelDispatch,
    dashboardEditBridge,
    dashboardEditorDispatch,
    dataExplorerDispatch,
    refs,
  ]);

  const runtime = useLocalRuntime(adapter, { initialMessages });
  useChatSessionLifecycle({
    runtime,
    refs,
    workspaceId: deps.workspace.id,
    user: deps.user,
    sessions: deps.sessions,
    contextTray: deps.contextTray,
    chatPanelDispatch,
  });

  const startNewChat = useCallback(() => {
    deps.sessions?.startDataSession();
  }, [deps.sessions]);

  return { runtime, startNewChat };
}
