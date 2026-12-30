import "fake-indexeddb/auto";
import { Model } from "@avandar/models";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { makeChatReplyCopyFromI18n } from "@/components/ChatPanel/useAvandarChatRuntime/makeChatReplyCopyFromI18n";
import { i18n } from "@/i18n/i18n";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import { applyChatModelTurnResponse } from "../applyChatModelTurnResponse";
import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext";
import type { ChatRuntimeCopy } from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";

const {
  applyChatTurnResponseMock,
  canEditWorkspaceDashboardMock,
  readChatMapMock,
} = vi.hoisted(() => {
  return {
    applyChatTurnResponseMock: vi.fn(),
    canEditWorkspaceDashboardMock: vi.fn(),
    readChatMapMock: vi.fn(),
  };
});

vi.mock("@/clients/dashboards/AgentDashboards/AgentDashboards", () => {
  return {
    AgentDashboards: {
      canEditWorkspaceDashboard: canEditWorkspaceDashboardMock,
    },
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
  canEditWorkspaceDashboardMock.mockReset().mockResolvedValue(true);
  readChatMapMock.mockReset();
  vi.mocked(AnalyticsClient.logEvent).mockReset();
});

describe("applyChatModelTurnResponse dashboard maps", () => {
  const MAP_ID = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";

  const _firstText = (
    result: Awaited<ReturnType<typeof applyChatModelTurnResponse>>,
  ): string => {
    const first = result.content?.[0];
    return first && "text" in first && typeof first.text === "string"
      ? first.text
      : "";
  };

  const _makeMapOptions = (
    overrides: Partial<Parameters<typeof applyChatModelTurnResponse>[0]> = {},
  ) => {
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
          ...makeChatReplyCopyFromI18n(i18n),
          dashboardOnlyBlock: "Open a dashboard first.",
        } as ChatRuntimeCopy,
      },
      parseSqlRef: { current: vi.fn() },
      dashboardEditorStateRef: { current: { activeDashboardId: "dash-1" } },
      dataExplorerDispatch: {},
      dashboardEditorDispatch: { queuePendingBlock: vi.fn() },
      chatPanelDispatch: { setPendingClarification: vi.fn() },
      ...overrides,
    });
  };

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
    expect(_firstText(result)).toMatch(/no longer available|unavailable/i);
  });

  it("keeps Explorer dashboard_only handling before map reads and clears pending clarification", async () => {
    const setPendingClarification = vi.fn();
    const result = await applyChatModelTurnResponse(
      _makeMapOptions({
        currentPageContext: Model.make("ChatPageContext", {
          app: "data-explorer",
        }),
        chatPanelDispatch: { setPendingClarification } as never,
      }),
    );
    expect(readChatMapMock).not.toHaveBeenCalled();
    expect(setPendingClarification).toHaveBeenCalledWith(undefined);
    expect(_firstText(result)).toBe("Open a dashboard first.");
  });

  it("queues a Map block after map access and dashboard editability both succeed", async () => {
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
    expect(canEditWorkspaceDashboardMock).toHaveBeenCalledWith({
      workspaceId: "workspace-1",
      dashboardId: "dash-1",
    });
    expect(queuePendingBlock).toHaveBeenCalledTimes(1);
    expect(AnalyticsClient.logEvent).toHaveBeenCalledTimes(1);
    const text = _firstText(result);
    expect(text).toMatch(/unsaved/i);
    expect(text).not.toContain("Fake Map");
  });

  const _runMapTurn = (
    overrides: Partial<Parameters<typeof applyChatModelTurnResponse>[0]> = {},
  ) => {
    const queuePendingBlock = vi.fn();
    const setPendingClarification = vi.fn();
    return {
      queuePendingBlock,
      setPendingClarification,
      result: applyChatModelTurnResponse(
        _makeMapOptions({
          dashboardEditorDispatch: { queuePendingBlock } as never,
          chatPanelDispatch: { setPendingClarification } as never,
          ...overrides,
        }),
      ),
    };
  };

  it("returns unavailable map copy and clears clarification", async () => {
    readChatMapMock.mockResolvedValueOnce({ kind: "unavailable" });
    const turn = _runMapTurn();
    expect(_firstText(await turn.result)).toMatch(
      /no longer available|unavailable/i,
    );
    expect(turn.setPendingClarification).toHaveBeenCalledWith(undefined);
  });

  it("returns dashboard-only copy when the page is not a dashboard", async () => {
    const turn = _runMapTurn({
      currentPageContext: Model.make("ChatPageContext", { app: "other" }),
    });
    expect(_firstText(await turn.result)).toBe("Open a dashboard first.");
    expect(readChatMapMock).not.toHaveBeenCalled();
    expect(turn.setPendingClarification).toHaveBeenCalledWith(undefined);
  });

  it("returns dashboard-only copy when the dashboard is not editable", async () => {
    readChatMapMock.mockResolvedValueOnce({
      kind: "ready",
      map: { id: MAP_ID, name: "Origins" },
    });
    canEditWorkspaceDashboardMock.mockResolvedValueOnce(false);
    const turn = _runMapTurn();
    expect(_firstText(await turn.result)).toBe("Open a dashboard first.");
    expect(turn.setPendingClarification).toHaveBeenCalledWith(undefined);
  });

  it("returns dashboard-only copy when the open editor switches dashboards", async () => {
    const editorStateRef = { current: { activeDashboardId: "dash-1" } };
    readChatMapMock.mockImplementationOnce(async () => {
      editorStateRef.current = { activeDashboardId: "dash-2" };
      return { kind: "ready", map: { id: MAP_ID, name: "Origins" } };
    });
    const turn = _runMapTurn({
      dashboardEditorStateRef: editorStateRef as never,
    });
    expect(_firstText(await turn.result)).toBe("Open a dashboard first.");
    expect(turn.setPendingClarification).toHaveBeenCalledWith(undefined);
  });

  it("returns an empty stale result without clearing clarification", async () => {
    const turn = _runMapTurn({
      currentPageContext: Model.make("ChatPageContext", { app: "other" }),
      isGenerationStale: () => {
        return true;
      },
    });
    expect(await turn.result).toEqual({ content: [] });
    expect(turn.setPendingClarification).not.toHaveBeenCalled();
    expect(turn.queuePendingBlock).not.toHaveBeenCalled();
    expect(AnalyticsClient.logEvent).not.toHaveBeenCalled();
  });

  it("preserves initial editor buffering only while the live page still targets the same dashboard", async () => {
    const queuePendingBlock = vi.fn();
    const pageContextRef: { current: ChatPageContext.T } = {
      current: Model.make("ChatPageContext", {
        app: "dashboards",
        dashboardId: "dash-1",
      }),
    };
    const emptyEditor = { current: { activeDashboardId: undefined } } as never;
    const readyMap = {
      kind: "ready" as const,
      map: { id: MAP_ID, name: "Origins" },
    };
    readChatMapMock.mockResolvedValueOnce(readyMap);

    await applyChatModelTurnResponse(
      _makeMapOptions({
        dashboardEditorStateRef: emptyEditor,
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
      return readyMap;
    });
    await applyChatModelTurnResponse(
      _makeMapOptions({
        dashboardEditorStateRef: emptyEditor,
        pageContextRef,
        dashboardEditorDispatch: { queuePendingBlock } as never,
      }),
    );
    expect(queuePendingBlock).not.toHaveBeenCalled();
  });
});
