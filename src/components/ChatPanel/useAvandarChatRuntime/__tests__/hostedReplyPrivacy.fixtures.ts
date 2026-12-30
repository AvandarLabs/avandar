import { Model } from "@avandar/models";
import { vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { createChatModelAdapter } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/createChatModelAdapter";
import { requestStoredSessionTitle } from "@/components/ChatPanel/useAvandarChatRuntime/requestStoredSessionTitle";
import type {
  AgentPageContext,
  AgentPageTile,
} from "$/agent/pageContext/AgentPageContext";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ChatSessionActions } from "@/components/ChatPanel/ChatSessionProvider/useChatSessions";
import type { CreateChatModelAdapterOptions } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/createChatModelAdapter";
import type {
  ChatModelAdapter,
  ChatModelRunResult,
  ThreadMessageLike,
} from "@assistant-ui/react";

/** Dashboard used by the hosted privacy suite and its test adapter. */
export const DASHBOARD_ID = "cccccccc-3333-4333-8333-cccccccccccc";

/** Adapter and session controls used by the hosted reply privacy suite. */
export type HostedReplyPrivacyFixture = {
  adapter: ChatModelAdapter;
  chatGenerationRef: { current: number };
  titleMaskRef: { current: ((text: string) => string) | undefined };
};

let workspaceCount = 0;

/** A fresh adapter on its own workspace, so no conversation carries over. */
export function makeHostedReplyPrivacyFixture(): HostedReplyPrivacyFixture {
  workspaceCount += 1;
  const workspaceId =
    `workspace-hosted-reply-${workspaceCount}` as Workspace.Id;
  const ref = <T>(current: T) => {
    return { current };
  };
  const chatGenerationRef = ref(0);
  const titleMaskRef = ref<((text: string) => string) | undefined>(undefined);
  const adapter = createChatModelAdapter(
    createPartialDoubleForTest<CreateChatModelAdapterOptions>({
      chatGenerationRef,
      lastTurnRef: ref(undefined),
      pageContextRef: ref(Model.make("ChatPageContext", { app: "dashboards" })),
      userRef: ref(undefined),
      workspaceIdRef: ref(workspaceId),
      workspaceRef: ref({
        id: workspaceId,
        slug: "acme",
      } satisfies Partial<Workspace.T>),
      pathnameRef: ref(`/acme/dashboards/edit/${DASHBOARD_ID}`),
      dashboardEditorStateRef: ref({}),
      parseSqlRef: ref(vi.fn()),
      copyRef: ref({ agentUnavailable: "Could not answer." }),
      dataExplorerDispatch: {},
      dashboardEditorDispatch: {},
      chatPanelDispatch: { setPendingClarification: vi.fn() },
      contextTrayRef: ref([]),
      sessionKindRef: ref("data"),
      activeSessionIdRef: ref(undefined),
      titleMaskRef,
    }),
  );
  return { adapter, chatGenerationRef, titleMaskRef };
}

/** One open data session, `s1`, still under its placeholder title. */
export function makeChatSessions(): ChatSessionActions {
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

/** Builds a dashboard page fixture, optionally filtering on a value. */
export function makeDashboardPage(lastNameValue?: string): AgentPageContext {
  const tiles: AgentPageTile[] = lastNameValue
    ? [
        {
          title: "Visits",
          chartType: "table",
          sql: `SELECT * FROM t WHERE "last_name" = '${lastNameValue}' AND (`,
        },
      ]
    : [];
  return {
    app: "dashboard",
    dashboard: { id: DASHBOARD_ID, name: "Outbreak", tiles },
  };
}

/** Builds a user message for hosted reply privacy tests. */
export function makeUserMessage(text: string): ThreadMessageLike {
  return { role: "user", content: [{ type: "text", text }], metadata: {} };
}

/** Round-trips a model run result through JSON as ChatThreadStore keeps it. */
export function makeStoredReplyFromRunResult(
  result: ChatModelRunResult,
): ThreadMessageLike {
  return JSON.parse(
    JSON.stringify({
      role: "assistant",
      content: result.content,
      metadata: { custom: result.metadata?.custom ?? {} },
    }),
  );
}

/** Requests a stored session title with standard test session defaults. */
export function requestTestSessionTitle(
  params: Readonly<{
    messages: readonly ThreadMessageLike[];
    mask: ((text: string) => string) | undefined;
  }>,
): void {
  requestStoredSessionTitle({
    messages: params.messages,
    mask: params.mask,
    sessionId: "s1",
    workspaceId: "ws-1",
    sessions: makeChatSessions(),
    locale: "en",
    placeholders: { data: "New chat", "case-design": "New case type" },
  });
}
