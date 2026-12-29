import {
  AssistantRuntimeProvider,
  ThreadPrimitive,
  useLocalRuntime,
} from "@assistant-ui/react";
import { Model } from "@avandar/models";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import { ChatSessionContext } from "@/components/ChatPanel/ChatSessionProvider/useChatSessions";
import { AssistantMessage } from "@/components/ChatPanel/ChatThread/AssistantMessage/AssistantMessage";
import { UserMessage } from "@/components/ChatPanel/ChatThread/UserMessage/UserMessage";
import { ChatThreadStore } from "@/components/ChatPanel/ChatThreadStore/ChatThreadStore";
import { createChatModelAdapter } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/createChatModelAdapter";
import {
  useChatRuntimeRefs,
  type ChatRuntimeDependencies,
} from "@/components/ChatPanel/useAvandarChatRuntime/useChatRuntimeRefs";
import { useChatSessionLifecycle } from "@/components/ChatPanel/useAvandarChatRuntime/useChatSessionLifecycle";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ChatSessionActions } from "@/components/ChatPanel/ChatSessionProvider/useChatSessions";
import type { CreateChatModelAdapterOptions } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/createChatModelAdapter";
import type { AssistantRuntime } from "@assistant-ui/react";

/** Workspace id used by clarification persistence lifecycle tests. */
export const CLARIFY_WORKSPACE_ID = "ws-clarify-lifecycle";
/** User id used by clarification persistence lifecycle tests. */
export const CLARIFY_USER_ID = "user-clarify-1";

function _makeSessions(selectedId: string): ChatSessionActions {
  const ids = ["s1", "s2"];
  return {
    index: {
      selectedId,
      openIds: ids,
      archivedIds: [],
      sessions: Object.fromEntries(
        ids.map((id) => {
          return [id, { id, kind: "data" as const, titleIsPlaceholder: true }];
        }),
      ),
    },
    startDataSession: vi.fn(),
    startCaseDesignSession: vi.fn(),
    selectSession: vi.fn(),
    archiveSession: vi.fn(),
    reopenSession: vi.fn(),
    deleteArchivedSession: vi.fn(),
    setSessionTitle: vi.fn(),
  };
}

function _buildRuntimeDeps(options: {
  workspace: Workspace.T;
  user: User.T;
  sessions: ChatSessionActions;
  chatPanelState: ReturnType<typeof ChatPanelStateManager.useState>;
}): ChatRuntimeDependencies {
  const { workspace, user, sessions, chatPanelState } = options;
  return createPartialDoubleForTest<ChatRuntimeDependencies>({
    workspace,
    user,
    pageContext: Model.make("ChatPageContext", { app: "other" }),
    pathname: `/${CLARIFY_WORKSPACE_ID}/settings`,
    dashboardEditorState: {},
    parseSql: vi.fn(),
    contextTray: chatPanelState.contextTray,
    pendingClarification: chatPanelState.pendingClarification,
    pendingCaseTypeDraft: chatPanelState.pendingCaseTypeDraft,
    sessions,
    activePlugins: [],
    copy: {
      messageNotSent: "(Not sent.)",
      agentUnavailable: "Unavailable.",
      sqlResultsReady: "Done.",
      sqlResultsEmpty: "No rows.",
      sqlQueryFailed: "Query failed.",
      sqlQueryApplied: "Applied.",
    },
    titleRequestCopy: {
      locale: "en",
      placeholders: { data: "New chat", "case-design": "New case type" },
    },
  });
}

const TEST_WORKSPACE = createPartialDoubleForTest<Workspace.T>({
  id: CLARIFY_WORKSPACE_ID,
  slug: CLARIFY_WORKSPACE_ID,
});
const TEST_USER = createPartialDoubleForTest<User.T>({ id: CLARIFY_USER_ID });

function useClarificationHarnessRuntime(sessionId: string) {
  const chatPanelState = ChatPanelStateManager.useState();
  const chatPanelDispatch = ChatPanelStateManager.useDispatch();
  const sessions = useMemo(() => {
    return _makeSessions(sessionId);
  }, [sessionId]);
  const [initialMessages] = useState(() => {
    return ChatThreadStore.readRecord({
      workspaceId: CLARIFY_WORKSPACE_ID,
      userId: CLARIFY_USER_ID,
      sessionId,
    }).messages;
  });
  const deps = useMemo(() => {
    return _buildRuntimeDeps({
      workspace: TEST_WORKSPACE,
      user: TEST_USER,
      sessions,
      chatPanelState,
    });
  }, [chatPanelState, sessions]);
  const refs = useChatRuntimeRefs(deps);
  const adapter = useMemo(() => {
    return createChatModelAdapter(
      createPartialDoubleForTest<CreateChatModelAdapterOptions>({
        ...refs,
        dataExplorerDispatch: {},
        dashboardEditorDispatch: {},
        chatPanelDispatch,
      }),
    );
  }, [chatPanelDispatch, refs]);
  const runtime = useLocalRuntime(adapter, { initialMessages });
  useChatSessionLifecycle({
    runtime,
    refs,
    workspaceId: TEST_WORKSPACE.id,
    user: TEST_USER,
    sessions,
    contextTray: chatPanelState.contextTray,
    chatPanelDispatch,
  });
  return { runtime, sessions };
}

/**
 * Mounts a real local chat runtime and session lifecycle inside
 * `ChatPanelStateManager.Provider` for clarification persistence tests.
 */
export function ClarificationLifecycleRuntimeHarness({
  sessionId,
  onRuntime,
}: Readonly<{
  sessionId: string;
  onRuntime: (runtime: AssistantRuntime) => void;
}>): ReactNode {
  const { runtime, sessions } = useClarificationHarnessRuntime(sessionId);
  useEffect(() => {
    onRuntime(runtime);
  }, [onRuntime, runtime]);
  return (
    <ChatSessionContext.Provider value={sessions}>
      <AssistantRuntimeProvider runtime={runtime}>
        <ThreadPrimitive.Messages
          components={{ UserMessage, AssistantMessage }}
        />
      </AssistantRuntimeProvider>
    </ChatSessionContext.Provider>
  );
}
