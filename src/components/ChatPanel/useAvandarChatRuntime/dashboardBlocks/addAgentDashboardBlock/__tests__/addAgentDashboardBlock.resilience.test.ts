/** Tests stale rejection catching and network errors for Map blocks. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { addAgentDashboardBlock } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/addAgentDashboardBlock/addAgentDashboardBlock";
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
vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return { AnalyticsClient: { logEvent: vi.fn() } };
});

const MAP_ID = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";

function _turn(options: {
  activeDashboardId?: string;
  isStale?: () => boolean;
}): DataAgentTurnOptions {
  return createPartialDoubleForTest<DataAgentTurnOptions>({
    workspaceId: "ws-1",
    apiMessages: [],
    isStale: options.isStale,
    dashboardEditor: options.activeDashboardId
      ? {
          activeDashboardId: options.activeDashboardId,
          getState: () => {
            return {
              activeDashboardId: options.activeDashboardId,
              editorData: { content: [] },
            };
          },
          dispatch: { queuePendingBlock: vi.fn() },
        }
      : undefined,
  });
}

afterEach(() => {
  vi.resetAllMocks();
});

describe("addAgentDashboardBlock stale rejection and network resilience", () => {
  it("returns stale when canEditWorkspaceDashboard or candidate lookup rejects on a stale turn", async () => {
    let stale = false;
    readChatMapMock.mockResolvedValue({
      kind: "ready",
      map: { id: MAP_ID, name: "Origins" },
    });
    canEditWorkspaceDashboardMock.mockImplementationOnce(async () => {
      stale = true;
      throw new TypeError("Failed to fetch");
    });

    const openStale = await addAgentDashboardBlock({
      turn: _turn({
        activeDashboardId: "d-open",
        isStale: () => {
          return stale;
        },
      }),
      cards: [],
      request: { dashboard: "current", block: { kind: "Map", mapId: MAP_ID } },
    });
    expect(openStale).toEqual({ kind: "stale" });

    stale = false;
    loadCandidatesMock.mockImplementationOnce(async () => {
      stale = true;
      throw new TypeError("Failed to fetch");
    });
    const namedStale = await addAgentDashboardBlock({
      turn: _turn({
        isStale: () => {
          return stale;
        },
      }),
      cards: [],
      request: { dashboard: "Ops", block: { kind: "Map", mapId: MAP_ID } },
    });
    expect(namedStale).toEqual({ kind: "stale" });
  });

  it("returns network_error on active transport failures for both readChatMap and dashboard RPCs", async () => {
    readChatMapMock.mockResolvedValueOnce({ kind: "network_error" });
    canEditWorkspaceDashboardMock.mockResolvedValueOnce(true);

    const mapNet = await addAgentDashboardBlock({
      turn: _turn({ activeDashboardId: "d-open" }),
      cards: [],
      request: { dashboard: "current", block: { kind: "Map", mapId: MAP_ID } },
    });
    expect(mapNet).toEqual({ kind: "network_error" });

    readChatMapMock.mockResolvedValueOnce({
      kind: "ready",
      map: { id: MAP_ID, name: "Origins" },
    });
    canEditWorkspaceDashboardMock.mockRejectedValueOnce(
      new TypeError("Failed to fetch"),
    );

    const rpcNet = await addAgentDashboardBlock({
      turn: _turn({ activeDashboardId: "d-open" }),
      cards: [],
      request: { dashboard: "current", block: { kind: "Map", mapId: MAP_ID } },
    });
    expect(rpcNet).toEqual({ kind: "network_error" });

    readChatMapMock.mockResolvedValueOnce({
      kind: "ready",
      map: { id: MAP_ID, name: "Origins" },
    });
    loadCandidatesMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    const namedNet = await addAgentDashboardBlock({
      turn: _turn({}),
      cards: [],
      request: { dashboard: "Ops", block: { kind: "Map", mapId: MAP_ID } },
    });
    expect(namedNet).toEqual({ kind: "network_error" });
  });
});
