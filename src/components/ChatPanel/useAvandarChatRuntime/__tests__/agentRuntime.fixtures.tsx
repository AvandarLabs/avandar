import { AssistantRuntimeProvider, useLocalRuntime } from "@assistant-ui/react";
/**
 * Shared helpers for `useLocalRuntime` + `createChatModelAdapter` integration
 * tests in this directory.
 */
import { Model } from "@avandar/models";
import { act, render } from "@testing-library/react";
import { expect, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { createChatModelAdapter } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/createChatModelAdapter";
import type { ChatSessionActions } from "@/components/ChatPanel/ChatSessionProvider/useChatSessions";
import type { CreateChatModelAdapterOptions } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/createChatModelAdapter";
import type {
  AssistantRuntime,
  ChatModelAdapter,
  ThreadMessageLike,
} from "@assistant-ui/react";
import type { StreamFn } from "@earendil-works/pi-agent-core";
import { propEq } from "@avandar/utils";

/** Default single-dataset fixture for agent runtime integration tests. */
export const DEFAULT_TEST_DATASETS = [
  {
    id: "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb",
    name: "visits.csv",
    columns: [{ name: "state", dataType: "varchar" }],
  },
];

type MakeTestChatAdapterOptions = {
  workspaceId: string;
  userId?: string;
  sessionId?: string;
  app?: "other" | "dashboards";
  overrides?: Partial<CreateChatModelAdapterOptions>;
};

type TestChatAdapterHandle = {
  adapter: ChatModelAdapter;
  chatGenerationRef: { current: number };
  lastTurnRef: CreateChatModelAdapterOptions["lastTurnRef"];
  titleMaskRef: { current: ((text: string) => string) | undefined };
  setRawSql: ReturnType<typeof vi.fn>;
  setPendingClarification: ReturnType<typeof vi.fn>;
  queuePendingBlock: ReturnType<typeof vi.fn>;
};

function _ref<T>(current: T): { current: T } {
  return { current };
}

function _buildAdapterDispatches(
  state: Omit<TestChatAdapterHandle, "adapter">,
) {
  return {
    dataExplorerDispatch: {
      setRawSql: state.setRawSql,
      setNlPrompt: vi.fn(),
      applySqlMapping: vi.fn(),
      applyChatQueryViz: vi.fn(),
    },
    dashboardEditorDispatch: { queuePendingBlock: state.queuePendingBlock },
    chatPanelDispatch: {
      setPendingClarification: state.setPendingClarification,
      setPendingCaseTypeDraft: vi.fn(),
    },
  };
}

function _buildAdapterOptions(
  params: Readonly<{
    options: MakeTestChatAdapterOptions;
    state: Omit<TestChatAdapterHandle, "adapter">;
  }>,
): CreateChatModelAdapterOptions {
  const { options, state } = params;
  const app = options.app ?? "other";
  return createPartialDoubleForTest<CreateChatModelAdapterOptions>({
    chatGenerationRef: state.chatGenerationRef,
    lastTurnRef: state.lastTurnRef,
    pageContextRef: _ref(
      Model.make("ChatPageContext", {
        app,
        ...(app === "dashboards" ? { dashboardId: "dash-1" } : {}),
      }),
    ),
    userRef: _ref(options.userId ? { id: options.userId } : undefined),
    workspaceIdRef: _ref(options.workspaceId),
    workspaceRef: _ref({ id: options.workspaceId, slug: "acme" }),
    pathnameRef: _ref("/acme/settings"),
    dashboardEditorStateRef: _ref(
      app === "dashboards"
        ? { activeDashboardId: "dash-1", pendingBlocks: [] }
        : {},
    ),
    parseSqlRef: _ref(vi.fn()),
    copyRef: _ref({
      messageNotSent: "(Message not sent.)",
      agentUnavailable: "Could not answer.",
      sqlQueryApplied: "Applied.",
    }),
    ..._buildAdapterDispatches(state),
    contextTrayRef: _ref([]),
    sessionKindRef: _ref("data"),
    activeSessionIdRef: _ref(options.sessionId),
    titleMaskRef: state.titleMaskRef,
    ...options.overrides,
  });
}

/** Builds a test `createChatModelAdapter` with controllable refs and spies. */
export function makeTestChatAdapter(
  options: MakeTestChatAdapterOptions,
): TestChatAdapterHandle {
  const state = {
    chatGenerationRef: _ref(0),
    lastTurnRef:
      _ref<CreateChatModelAdapterOptions["lastTurnRef"]["current"]>(undefined),
    titleMaskRef: _ref<((text: string) => string) | undefined>(undefined),
    setRawSql: vi.fn(),
    setPendingClarification: vi.fn(),
    queuePendingBlock: vi.fn(),
  };
  return {
    adapter: createChatModelAdapter(_buildAdapterOptions({ options, state })),
    ...state,
  };
}

/** Builds single-user-message `ChatModelAdapter.run` options for tests. */
export function makeUserRunOptions(
  options: Readonly<{ text: string; abortSignal?: AbortSignal }>,
): Parameters<ChatModelAdapter["run"]>[0] {
  return createPartialDoubleForTest<Parameters<ChatModelAdapter["run"]>[0]>({
    messages: [
      {
        role: "user",
        content: [{ type: "text", text: options.text }],
        metadata: {},
      },
    ],
    abortSignal: options.abortSignal,
  });
}

/** Extracts the last user message text from a `streamProxy` call context. */
export function getProxyLastUserText(context: Parameters<StreamFn>[1]): string {
  const userMessage = context.messages.findLast(propEq("role", "user"));
  const content = userMessage?.content;
  return typeof content === "string"
    ? content
    : (content
        ?.map((part) => {
          return part.type === "text" ? part.text : "";
        })
        .join("") ?? "");
}

/** Mounts a real `useLocalRuntime` inside `AssistantRuntimeProvider`. */
export async function mountLocalRuntime(
  adapter: ChatModelAdapter,
  initialMessages: readonly ThreadMessageLike[] = [],
): Promise<{ runtime: AssistantRuntime; unmount: () => void }> {
  let captured: AssistantRuntime | undefined;
  function Harness(): React.ReactNode {
    const runtime = useLocalRuntime(adapter, { initialMessages });
    captured = runtime;
    return (
      <AssistantRuntimeProvider runtime={runtime}>
        {null}
      </AssistantRuntimeProvider>
    );
  }
  const view = render(<Harness />);
  await vi.waitFor(() => {
    expect(captured?.thread.getState().capabilities.cancel).toBe(true);
  });
  return { runtime: captured!, unmount: view.unmount };
}

/** Appends a user message without awaiting its completion. */
export function sendThreadMessage(
  runtime: AssistantRuntime,
  text: string,
): void {
  act(() => {
    void runtime.thread.append({
      role: "user",
      content: [{ type: "text", text }],
    });
  });
}

/** Waits until the mounted thread finishes its active run. */
export async function waitForThreadIdle(
  runtime: AssistantRuntime,
): Promise<void> {
  await vi.waitFor(() => {
    expect(runtime.thread.getState().isRunning).toBe(false);
  });
}

/** Builds a single-session placeholder actions stub for title tests. */
export function makePlaceholderSessions(): ChatSessionActions {
  return {
    index: {
      selectedId: "s1",
      openIds: ["s1"],
      archivedIds: [],
      sessions: { s1: { id: "s1", kind: "data", titleIsPlaceholder: true } },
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
