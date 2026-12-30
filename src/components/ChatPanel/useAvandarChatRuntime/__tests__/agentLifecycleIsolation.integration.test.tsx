/**
 * Guards conversation identity isolation across remounted adapters and users,
 * suppression of abandoned turn outputs and late legacy side effects, and
 * stopping the hosted model handoff while acquiring the auth session.
 */
import { Model } from "@avandar/models";
import { act } from "@testing-library/react";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { TRY_AGAIN_LINE } from "$/agent/pageContext/buildAgentTurnText";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import {
  DEFAULT_TEST_DATASETS,
  makeTestChatAdapter,
  makeUserRunOptions,
  mountLocalRuntime,
  sendThreadMessage,
  waitForThreadIdle,
} from "@/components/ChatPanel/useAvandarChatRuntime/__tests__/agentRuntime.fixtures";
import { DataAgentDatasetCache } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/DataAgentDatasetCache";
import { runOfflineDataAgentTurn } from "@/components/ChatPanel/useAvandarChatRuntime/runOfflineDataAgentTurn/runOfflineDataAgentTurn";
import { PendingAcks } from "@/components/privacy/privacy-helpers/PendingAcks";
import { DataAgentFeature } from "@/lib/agent/dataAgent/browser/DataAgentFeature";
import {
  createAssistantMessage,
  scriptedStream,
  textMessage,
} from "@/lib/agent/dataAgent/createDataAgent/__tests__/createDataAgent.fixtures";
import { createOfflineDataAgent } from "@/lib/agent/dataAgent/offline/createOfflineDataAgent/createOfflineDataAgent";
import type { DataAgentTurnOptions } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";

const {
  streamProxyMock,
  runQueryMock,
  apiPostMock,
  getSessionMock,
  getAllDatasetsMock,
} = vi.hoisted(() => {
  return {
    streamProxyMock: vi.fn(),
    runQueryMock: vi.fn(),
    apiPostMock: vi.fn(),
    getSessionMock: vi.fn(),
    getAllDatasetsMock: vi.fn(),
  };
});

vi.mock("@earendil-works/pi-agent-core", async (importOriginal) => {
  return { ...(await importOriginal<object>()), streamProxy: streamProxyMock };
});

vi.mock("$/db/supabase/AvaSupabase", () => {
  return {
    AvaSupabase: {
      db: () => {
        return { auth: { getSession: getSessionMock } };
      },
      getEdgeFunctionsURL: () => {
        return "https://example.test";
      },
    },
  };
});

vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return { WorkspaceQuerySession: { runQuery: runQueryMock } };
});

vi.mock("@/clients/APIClient", () => {
  return { APIClient: { post: apiPostMock } };
});

vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return { AnalyticsClient: { logEvent: vi.fn() } };
});

vi.mock("@/stores/OfflineChatEngineStore/OfflineChatEngineStore", () => {
  return { OfflineChatEngineStore: { complete: vi.fn() } };
});

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: { getAllDatasetsWithColumns: getAllDatasetsMock },
  };
});

vi.mock("@/lib/dataDictionaries/loadColumnCodes/loadColumnCodes", () => {
  return { loadColumnCodes: vi.fn().mockResolvedValue(new Map()) };
});

vi.mock("@/lib/agent/dataAgent/browser/DataAgentFeature", () => {
  return { DataAgentFeature: { isEnabled: vi.fn().mockReturnValue(true) } };
});

vi.mock(
  "@/lib/agent/dataAgent/offline/createOfflineDataAgent/createOfflineDataAgent",
  { spy: true },
);

function _createAdapter(options: {
  workspaceId: string;
  userId: string;
  sessionId: string;
}) {
  return makeTestChatAdapter({ ...options, app: "dashboards" });
}

describe("agent lifecycle isolation and abandoned output suppression", () => {
  beforeAll(async () => {
    await import("@/components/ChatPanel/useAvandarChatRuntime/runDataAgentTurn/runDataAgentTurn");
  }, 20_000);

  beforeEach(() => {
    vi.mocked(DataAgentFeature.isEnabled).mockReturnValue(true);
    getSessionMock.mockResolvedValue({ data: { session: null } });
    getAllDatasetsMock.mockResolvedValue(DEFAULT_TEST_DATASETS);
    runQueryMock.mockImplementation(() => {
      return new Promise(() => {});
    });
  });

  afterEach(() => {
    PendingAcks.clearAll();
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.clearAllMocks();
  });

  it("starts an independent transcript without a retry marker for each adapter in the same workspace at generation 0", async () => {
    const firstStream = scriptedStream([
      textMessage("Secret answer for user one."),
    ]);
    const secondStream = scriptedStream([textMessage("Answer for user two.")]);
    streamProxyMock
      .mockImplementationOnce(firstStream)
      .mockImplementationOnce(secondStream);
    const first = _createAdapter({
      workspaceId: "ws-shared",
      userId: "user-1",
      sessionId: "session-1",
    });
    const second = _createAdapter({
      workspaceId: "ws-shared",
      userId: "user-2",
      sessionId: "session-2",
    });

    await first.adapter.run(makeUserRunOptions({ text: "How many visits?" }));
    await second.adapter.run(makeUserRunOptions({ text: "How many visits?" }));

    const secondContext = JSON.stringify(streamProxyMock.mock.calls[1]![1]);
    expect(secondContext).not.toContain("Secret answer for user one.");
    expect(secondContext).not.toContain(TRY_AGAIN_LINE);
  });

  it("suppresses preceding narration text when run_query is aborted and answers the follow-up", async () => {
    const narratedCall = createAssistantMessage(
      [
        { type: "text", text: "Let me run that query for you." },
        {
          type: "toolCall",
          id: "call-1",
          name: "run_query",
          arguments: {
            sql: 'SELECT count(*) FROM "t0"',
            summary: "Visits count.",
          },
        },
      ],
      "toolUse",
    );
    streamProxyMock
      .mockImplementationOnce(scriptedStream([narratedCall]))
      .mockImplementationOnce(
        scriptedStream([textMessage("Follow-up reply.")]),
      );
    const { adapter } = _createAdapter({
      workspaceId: "ws-narration",
      userId: "user-1",
      sessionId: "session-1",
    });
    const { runtime, unmount } = await mountLocalRuntime(adapter);
    try {
      sendThreadMessage(runtime, "Count visits");
      await vi.waitFor(() => {
        expect(runQueryMock).toHaveBeenCalledTimes(1);
      });
      act(() => {
        runtime.thread.cancelRun();
      });
      await waitForThreadIdle(runtime);
      expect(runtime.thread.getState().messages[1]?.content).toEqual([]);

      sendThreadMessage(runtime, "Just say hello");
      await waitForThreadIdle(runtime);
      expect(runtime.thread.getState().messages.at(-1)?.content).toEqual([
        { type: "text", text: "Follow-up reply." },
      ]);
    } finally {
      unmount();
    }
  });

  it("drops late legacy POST side effects on an aborted same-generation turn", async () => {
    vi.mocked(DataAgentFeature.isEnabled).mockReturnValue(false);
    const pendingPost = Promise.withResolvers<unknown>();
    apiPostMock.mockReturnValueOnce(pendingPost.promise);
    const { adapter, lastTurnRef, setRawSql, setPendingClarification } =
      _createAdapter({
        workspaceId: "ws-legacy-abort",
        userId: "user-1",
        sessionId: "session-1",
      });
    const controller = new AbortController();
    const run = Promise.resolve(
      adapter.run(
        makeUserRunOptions({
          text: "Show visits",
          abortSignal: controller.signal,
        }),
      ),
    );
    await vi.waitFor(() => {
      expect(apiPostMock).toHaveBeenCalledTimes(1);
    });
    controller.abort();
    pendingPost.resolve(
      Model.make("ChatResponse", {
        assistantText: "Late answer.",
        generatedSql: { sql: "SELECT 1" },
      }),
    );

    await expect(run).resolves.toEqual({
      content: [],
      status: { type: "incomplete", reason: "cancelled" },
    });
    expect(setRawSql).not.toHaveBeenCalled();
    expect(setPendingClarification).not.toHaveBeenCalled();
    expect(lastTurnRef.current).toBeUndefined();
  });

  it("does not call streamProxy when cancelled while acquiring the auth session", async () => {
    const pendingSession = Promise.withResolvers<{
      data: { session: null };
    }>();
    getSessionMock.mockReturnValueOnce(pendingSession.promise);
    const { adapter } = _createAdapter({
      workspaceId: "ws-session-abort",
      userId: "user-1",
      sessionId: "session-1",
    });
    const controller = new AbortController();
    const run = Promise.resolve(
      adapter.run(
        makeUserRunOptions({
          text: "How many visits?",
          abortSignal: controller.signal,
        }),
      ),
    );
    let settled = false;
    void run.then(() => {
      settled = true;
    });
    await vi.waitFor(() => {
      expect(getSessionMock).toHaveBeenCalledTimes(1);
    });
    controller.abort();
    try {
      await vi.waitFor(() => {
        expect(settled).toBe(true);
      });
      await expect(run).resolves.toEqual({
        content: [],
        status: { type: "incomplete", reason: "cancelled" },
      });
      expect(streamProxyMock).not.toHaveBeenCalled();
    } finally {
      pendingSession.resolve({ data: { session: null } });
      await run;
    }
  });

  it("isolates offline conversations and cached datasets across distinct users in the same workspace", async () => {
    const offlineAsk = vi.fn().mockResolvedValue({ text: "Offline reply." });
    vi.mocked(createOfflineDataAgent).mockImplementation(() => {
      return createPartialDoubleForTest<
        ReturnType<typeof createOfflineDataAgent>
      >({
        agent: { abort: vi.fn(), state: { messages: [] } },
        ask: offlineAsk,
      });
    });
    const baseTurn = createPartialDoubleForTest<DataAgentTurnOptions>({
      apiMessages: [
        Model.make("ChatClientMessage", { role: "user", content: "Visits?" }),
      ],
      workspaceId: "ws-offline-iso",
      chatGeneration: 0,
      parseSqlRef: { current: vi.fn() },
      dataExplorerDispatch: {},
      chatPanelDispatch: { setPendingClarification: vi.fn() },
      copy: { chartNotBuilt: "Chart not built." },
    });
    await runOfflineDataAgentTurn({
      ...baseTurn,
      currentUser: createPartialDoubleForTest<
        DataAgentTurnOptions["currentUser"]
      >({ id: "user-a" }),
      sessionId: "s-a",
    });
    await runOfflineDataAgentTurn({
      ...baseTurn,
      currentUser: createPartialDoubleForTest<
        DataAgentTurnOptions["currentUser"]
      >({ id: "user-b" }),
      sessionId: "s-b",
    });

    expect(createOfflineDataAgent).toHaveBeenCalledTimes(2);
    expect(DataAgentDatasetCache.read("ws-offline-iso", "user-a")).toHaveLength(
      1,
    );
    expect(DataAgentDatasetCache.read("ws-offline-iso", "user-b")).toHaveLength(
      1,
    );
    expect(
      DataAgentDatasetCache.read("ws-offline-iso", "user-c"),
    ).toBeUndefined();
  });

  it("does not dispatch an already aborted invocation after a newer generation replied", async () => {
    streamProxyMock.mockImplementation((model, context, options) => {
      return scriptedStream([textMessage("Current reply.")])(
        model,
        context,
        options,
      );
    });
    const first = makeTestChatAdapter({
      workspaceId: "ws-stale-evict",
      userId: "user-1",
      sessionId: "s-1",
    });
    first.chatGenerationRef.current = 1;
    await first.adapter.run(makeUserRunOptions({ text: "Current question" }));
    expect(streamProxyMock).toHaveBeenCalledTimes(1);
    const staleResult = await first.adapter.run(
      makeUserRunOptions({
        text: "Stale question",
        abortSignal: AbortSignal.abort(),
      }),
    );
    expect(staleResult).toEqual({
      content: [],
      status: { type: "incomplete", reason: "cancelled" },
    });
    expect(streamProxyMock).toHaveBeenCalledTimes(1);
  });
});
