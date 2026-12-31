import { AssistantRuntimeProvider, useLocalRuntime } from "@assistant-ui/react";
import { Model } from "@avandar/models";
import { useMemo, useState, type ReactNode } from "react";
import { vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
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

/** Identity and session selection passed to `mountHostedConsentLifecycle`. */
export type LifecycleTarget = {
  workspaceId: string;
  userId: string | undefined;
  sessionId: string | undefined;
  sessionIds?: readonly string[];
};

/** Mocked `ChatPanelStateManager` dispatch callbacks used by the harness. */
export type LifecycleDispatchMocks = {
  setOpenChat: ReturnType<typeof vi.fn>;
  setContextTray: ReturnType<typeof vi.fn>;
  setPendingClarification: ReturnType<typeof vi.fn>;
  setPendingCaseTypeDraft: ReturnType<typeof vi.fn>;
};

type Props = LifecycleTarget & {
  onRuntime: (runtime: AssistantRuntime) => void;
  chatPanelDispatch: LifecycleDispatchMocks;
};

function _makeSessions(
  options: Readonly<{ selectedId: string; ids?: readonly string[] }>,
): ChatSessionActions {
  const { selectedId, ids = ["s1", "s2"] } = options;
  return {
    index: {
      selectedId,
      openIds: [...ids],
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

function _makeDeps(
  options: Readonly<{
    workspace: Workspace.T;
    user: User.T | undefined;
    sessions: ChatSessionActions | undefined;
  }>,
): ChatRuntimeDependencies {
  const { workspace, user, sessions } = options;
  return createPartialDoubleForTest<ChatRuntimeDependencies>({
    workspace,
    user,
    pageContext: Model.make("ChatPageContext", { app: "other" }),
    pathname: `/${workspace.id}/settings`,
    dashboardEditorState: {},
    parseSql: vi.fn(),
    contextTray: [],
    pendingClarification: undefined,
    pendingCaseTypeDraft: undefined,
    sessions,
    activePlugins: [],
    copy: { messageNotSent: "(Not sent.)", agentUnavailable: "Unavailable." },
    titleRequestCopy: {
      locale: "en",
      placeholders: { data: "New chat", "case-design": "New case type" },
    },
  });
}

function _readInitialMessages(
  target: Readonly<
    Pick<LifecycleTarget, "workspaceId" | "userId" | "sessionId">
  >,
) {
  const { workspaceId, userId, sessionId } = target;
  if (!workspaceId || !userId || !sessionId) {
    return [];
  }
  return ChatThreadStore.readRecord({ workspaceId, userId, sessionId })
    .messages;
}

function _makeLifecycleAdapter(options: {
  refs: ReturnType<typeof useChatRuntimeRefs>;
  chatPanelDispatch: LifecycleDispatchMocks;
}) {
  return createChatModelAdapter(
    createPartialDoubleForTest<CreateChatModelAdapterOptions>({
      ...options.refs,
      dataExplorerDispatch: {},
      dashboardEditorDispatch: {},
      chatPanelDispatch: options.chatPanelDispatch,
    }),
  );
}

/**
 * Mounts real `useLocalRuntime`, `useChatRuntimeRefs`, and
 * `useChatSessionLifecycle` for one owner-session scope. Callers key this
 * component with `buildChatSessionRuntimeKey`.
 */
export function HostedConsentLifecycleHarness(
  props: Readonly<Props>,
): ReactNode {
  const { workspaceId, userId, sessionId, sessionIds, chatPanelDispatch } =
    props;
  const workspace = createPartialDoubleForTest<Workspace.T>({
    id: workspaceId,
    slug: workspaceId,
  });
  const user = userId
    ? createPartialDoubleForTest<User.T>({ id: userId })
    : undefined;
  const sessions = useMemo(() => {
    return sessionId
      ? _makeSessions({ selectedId: sessionId, ids: sessionIds })
      : undefined;
  }, [sessionId, sessionIds]);
  const [initialMessages] = useState(() => {
    return _readInitialMessages({ workspaceId, userId, sessionId });
  });
  const refs = useChatRuntimeRefs(_makeDeps({ workspace, user, sessions }));
  const adapter = useMemo(() => {
    return _makeLifecycleAdapter({ refs, chatPanelDispatch });
  }, [chatPanelDispatch, refs]);
  const runtime = useLocalRuntime(adapter, { initialMessages });
  useChatSessionLifecycle({
    runtime,
    refs,
    workspaceId: workspace.id,
    user,
    sessions,
    contextTray: [],
    cards: {},
    chatPanelDispatch:
      createPartialDoubleForTest<
        Parameters<typeof useChatSessionLifecycle>[0]["chatPanelDispatch"]
      >(chatPanelDispatch),
  });
  props.onRuntime(runtime);
  return (
    <AssistantRuntimeProvider runtime={runtime}>
      {null}
    </AssistantRuntimeProvider>
  );
}
