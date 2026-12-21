import "fake-indexeddb/auto";
import { Model } from "@avandar/models";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import { applyChatModelTurnResponse } from "./applyChatModelTurnResponse";
import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext";
import type { ChatRuntimeCopy } from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";

const { applyChatTurnResponseMock, readChatMapMock } = vi.hoisted(() => {
  return {
    applyChatTurnResponseMock: vi.fn(),
    readChatMapMock: vi.fn(),
  };
});

vi.mock("@/clients/maps/readChatMap/readChatMap", () => {
  return { readChatMap: readChatMapMock };
});

vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return { AnalyticsClient: { logEvent: vi.fn() } };
});

vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/waitForAppliedSqlOutcome/waitForAppliedSqlOutcome",
  () => {
    return { waitForAppliedSqlOutcome: vi.fn().mockResolvedValue("failed") };
  },
);

vi.mock(
  "@/components/ChatPanel/applyChatTurnResponse/applyChatTurnResponse",
  () => {
    return { applyChatTurnResponse: applyChatTurnResponseMock };
  },
);

beforeEach(() => {
  applyChatTurnResponseMock.mockReset().mockReturnValue({ content: [] });
  readChatMapMock.mockReset();
  vi.mocked(AnalyticsClient.logEvent).mockReset();
});

describe("applyChatModelTurnResponse", () => {
  it("labels the explorer's prompt with the question label", async () => {
    const setNlPrompt = vi.fn();

    await applyChatModelTurnResponse(
      createPartialDoubleForTest<
        Parameters<typeof applyChatModelTurnResponse>[0]
      >({
        response: Model.make("ChatResponse", {
          assistantText: "Here.",
          generatedSql: { sql: "SELECT 1" },
        }),
        apiMessages: [
          Model.make("ChatClientMessage", {
            role: "user",
            content: 'Show @"US deaths"',
          }),
        ],
        questionLabel: "Show @US deaths",
        currentUser: undefined,
        currentPageContext: Model.make("ChatPageContext", { app: "other" }),
        workspaceId: "workspace-1",
        isGenerationStale: () => {
          return false;
        },
        copyRef: { current: {} as ChatRuntimeCopy },
        parseSqlRef: { current: vi.fn() },
        dashboardEditorStateRef: { current: {} },
        dataExplorerDispatch: {
          setRawSql: vi.fn(),
          setNlPrompt,
          applySqlMapping: vi.fn(),
        },
        dashboardEditorDispatch: {},
        chatPanelDispatch: {},
      }),
    );

    expect(setNlPrompt).toHaveBeenCalledWith("Show @US deaths");
  });

  it("does not put a query on the explorer for a column comparison", async () => {
    const setRawSql = vi.fn();

    await applyChatModelTurnResponse(
      createPartialDoubleForTest<
        Parameters<typeof applyChatModelTurnResponse>[0]
      >({
        response: Model.make("ChatResponse", {
          assistantText:
            "They can be stacked only after renaming columns that differ.",
          generatedSql: { sql: "SELECT 1" },
        }),
        apiMessages: [
          Model.make("ChatClientMessage", {
            role: "user",
            content:
              "Are the two survey datasets appendable? Do they have similar columns?",
          }),
        ],
        currentUser: undefined,
        currentPageContext: Model.make("ChatPageContext", {
          app: "data-explorer",
        }),
        workspaceId: "workspace-1",
        isGenerationStale: () => {
          return false;
        },
        copyRef: { current: {} as ChatRuntimeCopy },
        parseSqlRef: { current: vi.fn() },
        dashboardEditorStateRef: { current: {} },
        dataExplorerDispatch: {
          setRawSql,
          setNlPrompt: vi.fn(),
          applySqlMapping: vi.fn(),
        },
        dashboardEditorDispatch: {},
        chatPanelDispatch: {},
      }),
    );

    expect(setRawSql).not.toHaveBeenCalled();
  });
});

describe("applyChatModelTurnResponse question cards", () => {
  beforeEach(async () => {
    await AvaDexie.DB.ClarificationAuditEntry.clear();
    const actual = await vi.importActual<
      typeof import("@/components/ChatPanel/applyChatTurnResponse/applyChatTurnResponse")
    >("@/components/ChatPanel/applyChatTurnResponse/applyChatTurnResponse");
    applyChatTurnResponseMock.mockImplementation(actual.applyChatTurnResponse);
  });

  it("records a card once and gives the card its row's audit id", async () => {
    const setPendingClarification = vi.fn();

    await applyChatModelTurnResponse(
      createPartialDoubleForTest<
        Parameters<typeof applyChatModelTurnResponse>[0]
      >({
        response: Model.make("ChatResponse", {
          assistantText: "Which state?",
          clarification: {
            question: "Which state do you mean?",
            responseShape: {
              kind: "fixed_options",
              options: ["Georgia", "Texas"],
              multi: false,
            },
            turnNumber: 1,
          },
        }),
        apiMessages: [
          Model.make("ChatClientMessage", {
            role: "user",
            content: "show me deaths in georgia",
          }),
        ],
        currentUser: undefined,
        currentPageContext: Model.make("ChatPageContext", { app: "other" }),
        workspaceId: "workspace-1",
        isGenerationStale: () => {
          return false;
        },
        copyRef: { current: {} as ChatRuntimeCopy },
        parseSqlRef: { current: vi.fn() },
        dashboardEditorStateRef: { current: {} },
        dataExplorerDispatch: {},
        dashboardEditorDispatch: {},
        chatPanelDispatch: { setPendingClarification },
      }),
    );

    const rows = await AvaDexie.DB.ClarificationAuditEntry.toArray();
    expect(rows).toHaveLength(1);
    expect(setPendingClarification).toHaveBeenCalledWith(
      expect.objectContaining({
        question: "Which state do you mean?",
        auditId: rows[0]!.id,
      }),
    );
  });
});

describe("applyChatModelTurnResponse dashboard maps", () => {
  const MAP_ID = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";

  function _firstText(
    result: Awaited<ReturnType<typeof applyChatModelTurnResponse>>,
  ): string {
    const first = result.content?.[0];
    return first && "text" in first && typeof first.text === "string"
      ? first.text
      : "";
  }

  function _makeMapOptions(
    overrides: Partial<Parameters<typeof applyChatModelTurnResponse>[0]> = {},
  ) {
    return createPartialDoubleForTest<
      Parameters<typeof applyChatModelTurnResponse>[0]
    >({
      response: Model.make("ChatResponse", {
        assistantText: 'Added "Fake Map" to your dashboard.',
        dashboardBlock: { kind: "Map", mapId: MAP_ID },
      }),
      apiMessages: [
        Model.make("ChatClientMessage", { role: "user", content: "Add map" }),
      ],
      currentUser: undefined,
      currentPageContext: Model.make("ChatPageContext", {
        app: "dashboards",
        dashboardId: "dash-1",
      }),
      workspaceId: "workspace-1",
      isGenerationStale: () => {
        return false;
      },
      copyRef: {
        current: {
          dashboardOnlyBlock: "Open a dashboard first.",
        } as ChatRuntimeCopy,
      },
      parseSqlRef: { current: vi.fn() },
      dashboardEditorStateRef: {
        current: { activeDashboardId: "dash-1" },
      },
      dataExplorerDispatch: {},
      dashboardEditorDispatch: { queuePendingBlock: vi.fn() },
      chatPanelDispatch: { setPendingClarification: vi.fn() },
      ...overrides,
    });
  }

  it("renders localized unavailable copy when response.mapUnavailable is set", async () => {
    const queuePendingBlock = vi.fn();
    const result = await applyChatModelTurnResponse(
      _makeMapOptions({
        response: Model.make("ChatResponse", {
          assistantText: "",
          mapUnavailable: true,
        }),
        dashboardEditorDispatch: { queuePendingBlock } as never,
      }),
    );

    expect(queuePendingBlock).not.toHaveBeenCalled();
    expect(AnalyticsClient.logEvent).not.toHaveBeenCalled();
    expect(result.content?.[0]).toMatchObject({
      type: "text",
      text: expect.stringMatching(/no longer available|unavailable/i),
    });
  });

  it("keeps Explorer dashboard_only handling before map reads", async () => {
    const result = await applyChatModelTurnResponse(
      _makeMapOptions({
        currentPageContext: Model.make("ChatPageContext", {
          app: "data-explorer",
        }),
      }),
    );

    expect(readChatMapMock).not.toHaveBeenCalled();
    expect(result.content).toEqual([
      { type: "text", text: "Open a dashboard first." },
    ]);
  });

  it("re-reads map access, queues one Map block, logs analytics, and returns unsaved copy without model text", async () => {
    readChatMapMock.mockResolvedValueOnce({
      kind: "ready",
      map: { id: MAP_ID, name: "Origins" },
    });
    const queuePendingBlock = vi.fn();

    const result = await applyChatModelTurnResponse(
      _makeMapOptions({
        dashboardEditorDispatch: { queuePendingBlock } as never,
      }),
    );

    expect(readChatMapMock).toHaveBeenCalledWith({
      workspaceId: "workspace-1",
      mapId: MAP_ID,
    });
    expect(queuePendingBlock).toHaveBeenCalledTimes(1);
    expect(queuePendingBlock).toHaveBeenCalledWith(
      expect.objectContaining({
        dashboardId: "dash-1",
        block: expect.objectContaining({
          type: "Map",
          props: expect.objectContaining({ mapId: MAP_ID }),
        }),
      }),
    );
    expect(AnalyticsClient.logEvent).toHaveBeenCalledTimes(1);
    const text = _firstText(result);
    expect(text).toMatch(/unsaved/i);
    expect(text).not.toContain("Fake Map");
  });

  it("rejects map placement when access fails, target is missing, or active editor switched", async () => {
    readChatMapMock.mockResolvedValueOnce({ kind: "unavailable" });
    const queuePendingBlock = vi.fn();
    const denied = await applyChatModelTurnResponse(
      _makeMapOptions({
        dashboardEditorDispatch: { queuePendingBlock } as never,
      }),
    );
    expect(queuePendingBlock).not.toHaveBeenCalled();
    expect(AnalyticsClient.logEvent).not.toHaveBeenCalled();
    expect(_firstText(denied)).toMatch(/no longer available|unavailable/i);

    const noTarget = await applyChatModelTurnResponse(
      _makeMapOptions({
        currentPageContext: Model.make("ChatPageContext", { app: "other" }),
        dashboardEditorDispatch: { queuePendingBlock } as never,
      }),
    );
    expect(readChatMapMock).not.toHaveBeenCalledTimes(2);
    expect(queuePendingBlock).not.toHaveBeenCalled();
    expect(_firstText(noTarget)).toMatch(/no longer available|unavailable/i);

    const editorStateRef = { current: { activeDashboardId: "dash-1" } };
    readChatMapMock.mockImplementationOnce(async () => {
      editorStateRef.current = { activeDashboardId: "dash-2" };
      return { kind: "ready", map: { id: MAP_ID, name: "Origins" } };
    });
    const switched = await applyChatModelTurnResponse(
      _makeMapOptions({
        dashboardEditorStateRef: editorStateRef as never,
        dashboardEditorDispatch: { queuePendingBlock } as never,
      }),
    );
    expect(queuePendingBlock).not.toHaveBeenCalled();
    expect(AnalyticsClient.logEvent).not.toHaveBeenCalled();
    expect(_firstText(switched)).toMatch(/no longer available|unavailable/i);
  });

  it("preserves initial editor buffering only while the live page still targets the same dashboard", async () => {
    const queuePendingBlock = vi.fn();
    const pageContextRef: { current: ChatPageContext.T } = {
      current: Model.make("ChatPageContext", {
        app: "dashboards",
        dashboardId: "dash-1",
      }),
    };
    readChatMapMock.mockResolvedValueOnce({
      kind: "ready",
      map: { id: MAP_ID, name: "Origins" },
    });

    await applyChatModelTurnResponse(
      _makeMapOptions({
        dashboardEditorStateRef: {
          current: { activeDashboardId: undefined },
        } as never,
        pageContextRef,
        dashboardEditorDispatch: { queuePendingBlock } as never,
      }),
    );
    expect(queuePendingBlock).toHaveBeenCalledTimes(1);

    queuePendingBlock.mockReset();
    readChatMapMock.mockImplementationOnce(async () => {
      pageContextRef.current = Model.make("ChatPageContext", {
        app: "dashboards",
        dashboardId: "dash-2",
      });
      return { kind: "ready", map: { id: MAP_ID, name: "Origins" } };
    });

    await applyChatModelTurnResponse(
      _makeMapOptions({
        dashboardEditorStateRef: {
          current: { activeDashboardId: undefined },
        } as never,
        pageContextRef,
        dashboardEditorDispatch: { queuePendingBlock } as never,
      }),
    );
    expect(queuePendingBlock).not.toHaveBeenCalled();
  });
});
