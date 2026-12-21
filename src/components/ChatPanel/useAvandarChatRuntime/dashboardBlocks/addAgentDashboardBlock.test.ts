import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { addAgentDashboardBlock } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/addAgentDashboardBlock";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import type { AgentDashboardBlockData } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import type { DataAgentTurnOptions } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";

const {
  loadCandidatesMock,
  canEditMock,
  canEditWorkspaceDashboardMock,
  readChatMapMock,
} = vi.hoisted(() => {
  return {
    loadCandidatesMock: vi.fn(),
    canEditMock: vi.fn(),
    canEditWorkspaceDashboardMock: vi.fn(),
    readChatMapMock: vi.fn(),
  };
});

vi.mock("@/clients/dashboards/agentDashboards/agentDashboards", () => {
  return {
    loadWorkspaceDashboardCandidates: loadCandidatesMock,
    canEditDashboard: canEditMock,
    canEditWorkspaceDashboard: canEditWorkspaceDashboardMock,
  };
});

vi.mock("@/clients/maps/readChatMap/readChatMap", () => {
  return { readChatMap: readChatMapMock };
});

vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return { AnalyticsClient: { logEvent: vi.fn() } };
});

const M1 = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
const MAP = { kind: "Map", mapId: M1 } as const;
const HEADING = { kind: "HeadingBlock", text: "Deaths" } as const;

/** The open editor, showing two blocks of the open dashboard. */
const EDITOR_STATE = {
  activeDashboardId: "d-open",
  editorData: {
    content: [
      { type: "Card", props: { id: "block-1", content: [], title: "First" } },
      { type: "Card", props: { id: "block-2", content: [], title: "Second" } },
    ],
  },
};

function _turn(overrides: Partial<DataAgentTurnOptions>): DataAgentTurnOptions {
  return {
    workspaceId: "ws-1",
    pageContext: {
      app: "dashboard",
      dashboard: { id: "d-open", name: "COVID 2022", tiles: [] },
    },
    dashboardEditor: {
      activeDashboardId: "d-open",
      dispatch: { queuePendingBlock: vi.fn() },
      getState: () => {
        return EDITOR_STATE;
      },
    },
    ...overrides,
  } as DataAgentTurnOptions;
}

describe("addAgentDashboardBlock", () => {
  it("queues a block for the open editor unsaved", async () => {
    canEditMock.mockResolvedValue(true);
    const turn = _turn({});
    const cards: AgentDashboardBlockData[] = [];

    await expect(
      addAgentDashboardBlock({
        turn,
        cards,
        request: { dashboard: "current", block: HEADING },
      }),
    ).resolves.toEqual({ kind: "added_to_editor" });
    expect(
      turn.dashboardEditor?.dispatch.queuePendingBlock,
    ).toHaveBeenCalledWith(expect.objectContaining({ dashboardId: "d-open" }));
    expect(cards).toEqual([]);
  });

  it("adds a card for a workspace dashboard by name", async () => {
    canEditMock.mockResolvedValue(true);
    loadCandidatesMock.mockResolvedValue([
      { id: "d-mortality", name: "Mortality", chartCount: 2 },
    ]);
    const cards: AgentDashboardBlockData[] = [];

    await expect(
      addAgentDashboardBlock({
        turn: _turn({}),
        cards,
        request: { dashboard: "Mortality", block: HEADING },
      }),
    ).resolves.toEqual({ kind: "card_shown" });
    expect(cards).toHaveLength(1);
    expect(cards[0]?.candidates).toEqual([
      { id: "d-mortality", name: "Mortality", chartCount: 2 },
    ]);
  });

  it("matches a mentioned dashboard before the workspace", async () => {
    canEditMock.mockResolvedValue(true);
    loadCandidatesMock.mockClear();
    const turn = _turn({
      gadgetContext: {
        attachedRefs: [],
        contexts: new Map([
          [
            "dashboard:d-mention",
            {
              kind: "dashboard",
              ref: {
                gadgetType: "dashboard",
                gadgetId: "d-mention",
                subId: null,
              },
              name: "Mortality",
              tiles: [],
            },
          ],
        ]),
      },
    });
    const cards: AgentDashboardBlockData[] = [];

    await addAgentDashboardBlock({
      turn,
      cards,
      request: { dashboard: "Mortality", block: HEADING },
    });

    expect(loadCandidatesMock).not.toHaveBeenCalled();
    expect(cards[0]?.candidates[0]?.id).toBe("d-mention");
  });

  it("finds nothing for an unknown name", async () => {
    canEditMock.mockResolvedValue(true);
    loadCandidatesMock.mockResolvedValue([]);

    await expect(
      addAgentDashboardBlock({
        turn: _turn({}),
        cards: [],
        request: { dashboard: "Budget", block: HEADING },
      }),
    ).resolves.toEqual({ kind: "not_found" });
  });

  describe("when the agent names a dashboard twice in one turn", () => {
    function _ask({
      turn,
      dashboard,
    }: {
      turn: DataAgentTurnOptions;
      dashboard: string;
    }) {
      return addAgentDashboardBlock({
        turn,
        cards: [],
        request: { dashboard, block: HEADING },
      });
    }

    it("loads the workspace's dashboards once", async () => {
      canEditMock.mockResolvedValue(true);
      loadCandidatesMock.mockReset();
      loadCandidatesMock.mockResolvedValue([
        { id: "d-mortality", name: "Mortality" },
      ]);
      const turn = _turn({});

      await expect(_ask({ turn, dashboard: "Budget" })).resolves.toEqual({
        kind: "not_found",
      });
      await expect(_ask({ turn, dashboard: "Mortality" })).resolves.toEqual({
        kind: "card_shown",
      });

      expect(loadCandidatesMock).toHaveBeenCalledTimes(1);
    });

    it("loads them again on the next turn", async () => {
      canEditMock.mockResolvedValue(true);
      loadCandidatesMock.mockReset();
      loadCandidatesMock.mockResolvedValue([]);

      await _ask({ turn: _turn({}), dashboard: "Budget" });
      await _ask({ turn: _turn({}), dashboard: "Budget" });

      expect(loadCandidatesMock).toHaveBeenCalledTimes(2);
    });

    it("loads again after a load failed", async () => {
      canEditMock.mockResolvedValue(true);
      loadCandidatesMock.mockReset();
      loadCandidatesMock
        .mockRejectedValueOnce(new Error("offline"))
        .mockResolvedValue([{ id: "d-mortality", name: "Mortality" }]);
      const turn = _turn({});

      await expect(_ask({ turn, dashboard: "Mortality" })).rejects.toThrow(
        "offline",
      );
      await expect(_ask({ turn, dashboard: "Mortality" })).resolves.toEqual({
        kind: "card_shown",
      });
    });
  });

  describe("analytics", () => {
    beforeEach(() => {
      vi.mocked(AnalyticsClient.logEvent).mockClear();
    });

    it("logs a block queued into the open editor with the editor's count", async () => {
      canEditMock.mockResolvedValue(true);

      await addAgentDashboardBlock({
        turn: _turn({}),
        cards: [],
        request: { dashboard: "current", block: HEADING },
      });

      expect(AnalyticsClient.logEvent).toHaveBeenCalledTimes(1);
      expect(AnalyticsClient.logEvent).toHaveBeenCalledWith({
        event: "dashboard.block_added_via_chat",
        workspaceId: "ws-1",
        app: "dashboards",
        payload: {
          blockKind: "HeadingBlock",
          dashboardId: "d-open",
          blockCountAfter: 3,
        },
      });
    });

    it("logs nothing when the block goes on a card", async () => {
      canEditMock.mockResolvedValue(true);
      loadCandidatesMock.mockResolvedValue([
        { id: "d-mortality", name: "Mortality" },
      ]);

      await addAgentDashboardBlock({
        turn: _turn({}),
        cards: [],
        request: { dashboard: "Mortality", block: HEADING },
      });

      expect(AnalyticsClient.logEvent).not.toHaveBeenCalled();
    });
  });

  describe("Map access and placement checks", () => {
    const READY_MAP = { kind: "ready" as const, map: { id: M1, name: "Origins" } };

    beforeEach(() => {
      vi.clearAllMocks();
      canEditMock.mockResolvedValue(true);
      canEditWorkspaceDashboardMock.mockResolvedValue(true);
      readChatMapMock.mockResolvedValue(READY_MAP);
    });

    it("rejects offline Map placement before loading dashboard targets", async () => {
      const turn = _turn({ isOffline: true });
      const cards: AgentDashboardBlockData[] = [];
      const outcome = await addAgentDashboardBlock({
        turn,
        cards,
        request: { dashboard: "Mortality", block: MAP },
      });

      expect(outcome).toEqual({ kind: "map_unavailable" });
      expect(readChatMapMock).not.toHaveBeenCalled();
      expect(loadCandidatesMock).not.toHaveBeenCalled();
      expect(cards).toEqual([]);
      expect(AnalyticsClient.logEvent).not.toHaveBeenCalled();
    });

    it("places a verified Map in an open editor or on a pending card", async () => {
      const turn = _turn({});
      const cards: AgentDashboardBlockData[] = [];

      await expect(
        addAgentDashboardBlock({
          turn,
          cards,
          request: { dashboard: "current", block: MAP },
        }),
      ).resolves.toEqual({ kind: "added_to_editor" });
      expect(
        turn.dashboardEditor?.dispatch.queuePendingBlock,
      ).toHaveBeenCalledTimes(1);
      expect(readChatMapMock).toHaveBeenCalledTimes(1);
      expect(canEditWorkspaceDashboardMock).toHaveBeenCalledTimes(1);
      expect(AnalyticsClient.logEvent).toHaveBeenCalledTimes(1);

      loadCandidatesMock.mockResolvedValue([
        { id: "d-other", name: "Mortality" },
      ]);
      await expect(
        addAgentDashboardBlock({
          turn: _turn({}),
          cards,
          request: { dashboard: "Mortality", block: MAP },
        }),
      ).resolves.toEqual({ kind: "card_shown" });
      expect(cards).toHaveLength(1);
      expect(cards[0]?.block).toEqual(MAP);
    });

    it("fails closed when map access is revoked before placement recheck or target is cross-workspace", async () => {
      readChatMapMock.mockResolvedValueOnce({ kind: "unavailable" });
      const turn = _turn({});

      await expect(
        addAgentDashboardBlock({
          turn,
          cards: [],
          request: { dashboard: "current", block: MAP },
        }),
      ).resolves.toEqual({ kind: "map_unavailable" });
      expect(
        turn.dashboardEditor?.dispatch.queuePendingBlock,
      ).not.toHaveBeenCalled();
      expect(AnalyticsClient.logEvent).not.toHaveBeenCalled();

      readChatMapMock.mockResolvedValue(READY_MAP);
      canEditWorkspaceDashboardMock.mockResolvedValue(false);
      loadCandidatesMock.mockResolvedValue([
        { id: "d-foreign", name: "Foreign" },
      ]);
      await expect(
        addAgentDashboardBlock({
          turn: _turn({}),
          cards: [],
          request: { dashboard: "Foreign", block: MAP },
        }),
      ).resolves.toEqual({ kind: "not_found" });
    });

    it("rejects placement when the turn becomes stale or the live editor switches during awaits", async () => {
      let liveEditorId: string | undefined = "d-open";
      let stale = false;
      readChatMapMock.mockImplementationOnce(async () => {
        liveEditorId = "d-switched";
        return READY_MAP;
      });
      const turn = _turn({
        dashboardEditor: createPartialDoubleForTest<
          NonNullable<DataAgentTurnOptions["dashboardEditor"]>
        >({
          activeDashboardId: "d-open",
          dispatch: { queuePendingBlock: vi.fn() },
          getState: () => {
            return { ...EDITOR_STATE, activeDashboardId: liveEditorId };
          },
        }),
        isStale: () => {
          return stale;
        },
      });

      await expect(
        addAgentDashboardBlock({
          turn,
          cards: [],
          request: { dashboard: "current", block: MAP },
        }),
      ).resolves.toEqual({ kind: "no_current" });
      expect(
        turn.dashboardEditor?.dispatch.queuePendingBlock,
      ).not.toHaveBeenCalled();

      liveEditorId = "d-open";
      canEditWorkspaceDashboardMock.mockImplementationOnce(async () => {
        stale = true;
        return true;
      });
      const staleOutcome = await addAgentDashboardBlock({
        turn,
        cards: [],
        request: { dashboard: "current", block: MAP },
      });
      expect(staleOutcome).toEqual({ kind: "stale" });
      expect(
        turn.dashboardEditor?.dispatch.queuePendingBlock,
      ).not.toHaveBeenCalled();
    });
  });
});
