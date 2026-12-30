import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { addAgentDashboardBlock } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/addAgentDashboardBlock/addAgentDashboardBlock";
import { getDashboardTargetFromTurn } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/getDashboardTargetFromTurn";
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

vi.mock("@/clients/dashboards/AgentDashboards/AgentDashboards", () => {
  return {
    AgentDashboards: {
      loadWorkspaceDashboardCandidates: loadCandidatesMock,
      canEditDashboard: canEditMock,
      canEditWorkspaceDashboard: canEditWorkspaceDashboardMock,
    },
  };
});

vi.mock("@/clients/maps/readChatMap/readChatMap", () => {
  return { readChatMap: readChatMapMock };
});

vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/getDashboardTargetFromTurn",
  { spy: true },
);

vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return { AnalyticsClient: { logEvent: vi.fn() } };
});

const M1 = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
const MAP = { kind: "Map", mapId: M1 } as const;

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
    apiMessages: [],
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

describe("addAgentDashboardBlock maps", () => {
  describe("Map access and placement checks", () => {
    const READY_MAP = {
      kind: "ready" as const,
      map: { id: M1, name: "Origins" },
    };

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

    it("places a verified Map in an open editor", async () => {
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
    });

    it.each([
      { canEdit: false, expectedOutcome: "no_current", deliveries: 0 },
      { canEdit: true, expectedOutcome: "added_to_editor", deliveries: 1 },
    ])(
      "returns $expectedOutcome for a resolved map editor",
      async ({ canEdit, expectedOutcome, deliveries }) => {
        const turn = _turn({});
        const cards: AgentDashboardBlockData[] = [];
        vi.mocked(getDashboardTargetFromTurn).mockResolvedValueOnce({
          kind: "editor",
          dashboardId: "d-open",
        });
        canEditWorkspaceDashboardMock.mockResolvedValue(canEdit);

        const outcome = await addAgentDashboardBlock({
          turn,
          cards,
          request: { dashboard: "Sales overview", block: MAP },
        });

        expect(canEditWorkspaceDashboardMock).toHaveBeenCalledWith({
          workspaceId: "ws-1",
          dashboardId: "d-open",
        });
        expect(outcome).toEqual({ kind: expectedOutcome });
        expect(
          turn.dashboardEditor?.dispatch.queuePendingBlock,
        ).toHaveBeenCalledTimes(deliveries);
        expect(cards).toEqual([]);
        expect(AnalyticsClient.logEvent).toHaveBeenCalledTimes(deliveries);
      },
    );

    it("shows a pending card for a verified Map on another dashboard", async () => {
      const cards: AgentDashboardBlockData[] = [];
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

    it("fails closed when map access is revoked before the placement recheck", async () => {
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
    });

    it("returns not_found when the named dashboard is outside the workspace", async () => {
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

    it("returns no_current when the live editor switches during the map read", async () => {
      let liveEditorId: string | undefined = "d-open";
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
    });

    it.each([
      { delivery: "applied", expected: "added_to_editor", events: 1 },
      { delivery: "stale", expected: "stale", events: 0 },
    ])(
      "returns $expected when the bridge settles during editor load",
      async ({ delivery, expected, events }) => {
        const submit = vi.fn().mockResolvedValue(delivery);
        const turn = _turn({
          dashboardEditor: createPartialDoubleForTest<
            NonNullable<DataAgentTurnOptions["dashboardEditor"]>
          >({
            dispatch: { queuePendingBlock: vi.fn() },
            getState: () => {
              return { ...EDITOR_STATE, activeDashboardId: undefined };
            },
            route: { dashboardId: "d-open", epoch: 3 },
            bridge: {
              getRoute: () => {
                return { dashboardId: "d-open", epoch: 3 };
              },
              submit,
            },
          }),
        });

        const outcome = await addAgentDashboardBlock({
          turn,
          cards: [],
          request: { dashboard: "current", block: MAP },
        });

        expect(outcome).toEqual({ kind: expected });
        expect(submit).toHaveBeenCalledTimes(1);
        expect(submit).toHaveBeenCalledWith(
          expect.objectContaining({ dashboardId: "d-open", epoch: 3 }),
        );
        expect(AnalyticsClient.logEvent).toHaveBeenCalledTimes(events);
      },
    );

    it("returns stale when the turn becomes stale during the access check", async () => {
      let stale = false;
      canEditWorkspaceDashboardMock.mockImplementationOnce(async () => {
        stale = true;
        return true;
      });
      const turn = _turn({
        isStale: () => {
          return stale;
        },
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
