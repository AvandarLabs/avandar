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
import {
  ChatThreadStore,
  type StoredPendingClarification,
} from "@/components/ChatPanel/ChatThreadStore/ChatThreadStore";
import {
  useChatRuntimeRefs,
  type ChatRuntimeDependencies,
  type ChatRuntimeRefs,
} from "@/components/ChatPanel/useAvandarChatRuntime/useChatRuntimeRefs";
import { useChatSessionLifecycle } from "@/components/ChatPanel/useAvandarChatRuntime/useChatSessionLifecycle";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ChatSessionKind } from "@/components/ChatPanel/ChatSessionIndex/ChatSessionIndex";
import type { ChatSessionActions } from "@/components/ChatPanel/ChatSessionProvider/useChatSessions";
import type { AssistantRuntime, ChatModelAdapter } from "@assistant-ui/react";

/** Workspace id used by action-turn persistence tests. */
export const ACTION_WORKSPACE_ID = "ws-action-persist";
/** User id used by action-turn persistence tests. */
export const ACTION_USER_ID = "user-action-1";
/** Session id used by action-turn persistence tests. */
export const ACTION_SESSION_ID = "s1";
/** Clarification question used by action-turn persistence tests. */
export const ACTION_QUESTION = "Which region do you mean?";

/** Seeded pending clarification card for action-turn persistence tests. */
export const ACTION_PENDING_CARD: StoredPendingClarification = {
  question: ACTION_QUESTION,
  responseShape: {
    kind: "fixed_options",
    options: ["North", "South"],
    multi: false,
  },
  turnNumber: 1,
  auditId: "audit-card-1",
  assistantMessageId: "assistant-card-1",
};

/** Runtime handle exposed by `ActionTurnLifecycleHarness` to tests. */
export type ActionTurnHarnessHandle = {
  runtime: AssistantRuntime;
  refs: ChatRuntimeRefs;
  dispatch: ReturnType<typeof ChatPanelStateManager.useDispatch>;
};

function _makeSessions(options: {
  selectedId: string;
  kind: ChatSessionKind;
}): ChatSessionActions {
  const { selectedId, kind } = options;
  return {
    index: {
      selectedId,
      openIds: [selectedId],
      archivedIds: [],
      sessions: {
        [selectedId]: {
          id: selectedId,
          kind,
          titleIsPlaceholder: true,
        },
      },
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

function _buildDeps(options: {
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
    pathname: `/${ACTION_WORKSPACE_ID}/settings`,
    dashboardEditorState: {},
    parseSql: vi.fn(),
    contextTray: chatPanelState.contextTray,
    pendingClarification: chatPanelState.pendingClarification,
    pendingCaseTypeDraft: chatPanelState.pendingCaseTypeDraft,
    sessions,
    activePlugins: [],
    copy: { messageNotSent: "(Not sent.)", agentUnavailable: "Unavailable." },
    titleRequestCopy: {
      locale: "en",
      placeholders: { data: "New chat", "case-design": "New case type" },
    },
  });
}

/** Seeds a saved clarification thread in ChatThreadStore for action tests. */
export function seedSavedClarificationThread(): void {
  ChatThreadStore.writeRecord({
    workspaceId: ACTION_WORKSPACE_ID,
    userId: ACTION_USER_ID,
    sessionId: ACTION_SESSION_ID,
    messages: [
      {
        id: "user-q1",
        role: "user",
        content: [{ type: "text", text: "How many cases?" }],
      },
      {
        id: "assistant-card-1",
        role: "assistant",
        content: [{ type: "text", text: ACTION_QUESTION }],
      },
    ],
    pendingClarification: ACTION_PENDING_CARD,
  });
}

function useActionTurnHarnessRuntime(
  options: Readonly<{
    adapter: ChatModelAdapter;
    sessionKind: ChatSessionKind;
  }>,
) {
  const { adapter, sessionKind } = options;
  const chatPanelState = ChatPanelStateManager.useState();
  const chatPanelDispatch = ChatPanelStateManager.useDispatch();
  const workspace = useMemo(() => {
    return createPartialDoubleForTest<Workspace.T>({
      id: ACTION_WORKSPACE_ID,
      slug: ACTION_WORKSPACE_ID,
    });
  }, []);
  const user = useMemo(() => {
    return createPartialDoubleForTest<User.T>({ id: ACTION_USER_ID });
  }, []);
  const sessions = useMemo(() => {
    return _makeSessions({ selectedId: ACTION_SESSION_ID, kind: sessionKind });
  }, [sessionKind]);
  const [initialMessages] = useState(() => {
    return ChatThreadStore.readRecord({
      workspaceId: ACTION_WORKSPACE_ID,
      userId: ACTION_USER_ID,
      sessionId: ACTION_SESSION_ID,
    }).messages;
  });
  const deps = useMemo(() => {
    return _buildDeps({ workspace, user, sessions, chatPanelState });
  }, [chatPanelState, sessions, user, workspace]);
  const refs = useChatRuntimeRefs(deps);
  const runtime = useLocalRuntime(adapter, { initialMessages });
  useChatSessionLifecycle({
    runtime,
    refs,
    workspaceId: workspace.id,
    user,
    sessions,
    contextTray: chatPanelState.contextTray,
    chatPanelDispatch,
  });
  return { runtime, refs, sessions, chatPanelDispatch };
}

/**
 * Renders the real chat runtime and session lifecycle for action-turn
 * persistence integration tests.
 */
export function ActionTurnLifecycleHarness({
  adapter,
  onHandle,
  sessionKind = "data",
}: Readonly<{
  adapter: ChatModelAdapter;
  onHandle: (handle: ActionTurnHarnessHandle) => void;
  sessionKind?: ChatSessionKind;
}>): ReactNode {
  const { runtime, refs, sessions, chatPanelDispatch } =
    useActionTurnHarnessRuntime({ adapter, sessionKind });
  useEffect(() => {
    onHandle({ runtime, refs, dispatch: chatPanelDispatch });
  }, [chatPanelDispatch, onHandle, refs, runtime]);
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
