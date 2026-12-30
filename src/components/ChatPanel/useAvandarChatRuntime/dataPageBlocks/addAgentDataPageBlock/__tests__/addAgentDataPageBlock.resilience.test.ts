/** Tests stale rejection catching and network errors for Map blocks. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { addAgentDataPageBlock } from "@/components/ChatPanel/useAvandarChatRuntime/dataPageBlocks/addAgentDataPageBlock/addAgentDataPageBlock";
import type { DataAgentTurnOptions } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";

const {
  loadCandidatesMock,
  canEditMock,
  canEditWorkspaceDataPageMock,
  readChatMapMock,
} = vi.hoisted(() => {
  return {
    loadCandidatesMock: vi.fn(),
    canEditMock: vi.fn(),
    canEditWorkspaceDataPageMock: vi.fn(),
    readChatMapMock: vi.fn(),
  };
});

vi.mock("@/clients/dataPages/AgentDataPages/AgentDataPages", () => {
  return {
    AgentDataPages: {
      loadWorkspaceDataPageCandidates: loadCandidatesMock,
      canEditDataPage: canEditMock,
      canEditWorkspaceDataPage: canEditWorkspaceDataPageMock,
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
  activeDataPageId?: string;
  isStale?: () => boolean;
}): DataAgentTurnOptions {
  return createPartialDoubleForTest<DataAgentTurnOptions>({
    workspaceId: "ws-1",
    isStale: options.isStale,
    dataPageEditor: options.activeDataPageId
      ? {
          activeDataPageId: options.activeDataPageId,
          getState: () => {
            return {
              activeDataPageId: options.activeDataPageId,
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

describe("addAgentDataPageBlock stale rejection and network resilience", () => {
  it("returns stale when canEditWorkspaceDataPage or candidate lookup rejects on a stale turn", async () => {
    let stale = false;
    readChatMapMock.mockResolvedValue({
      kind: "ready",
      map: { id: MAP_ID, name: "Origins" },
    });
    canEditWorkspaceDataPageMock.mockImplementationOnce(async () => {
      stale = true;
      throw new TypeError("Failed to fetch");
    });

    const openStale = await addAgentDataPageBlock({
      turn: _turn({
        activeDataPageId: "d-open",
        isStale: () => {
          return stale;
        },
      }),
      cards: [],
      request: { dataPage: "current", block: { kind: "Map", mapId: MAP_ID } },
    });
    expect(openStale).toEqual({ kind: "stale" });

    stale = false;
    loadCandidatesMock.mockImplementationOnce(async () => {
      stale = true;
      throw new TypeError("Failed to fetch");
    });
    const namedStale = await addAgentDataPageBlock({
      turn: _turn({
        isStale: () => {
          return stale;
        },
      }),
      cards: [],
      request: { dataPage: "Ops", block: { kind: "Map", mapId: MAP_ID } },
    });
    expect(namedStale).toEqual({ kind: "stale" });
  });

  it("returns network_error on active transport failures for both readChatMap and dashboard RPCs", async () => {
    readChatMapMock.mockResolvedValueOnce({ kind: "network_error" });
    canEditWorkspaceDataPageMock.mockResolvedValueOnce(true);

    const mapNet = await addAgentDataPageBlock({
      turn: _turn({ activeDataPageId: "d-open" }),
      cards: [],
      request: { dataPage: "current", block: { kind: "Map", mapId: MAP_ID } },
    });
    expect(mapNet).toEqual({ kind: "network_error" });

    readChatMapMock.mockResolvedValueOnce({
      kind: "ready",
      map: { id: MAP_ID, name: "Origins" },
    });
    canEditWorkspaceDataPageMock.mockRejectedValueOnce(
      new TypeError("Failed to fetch"),
    );

    const rpcNet = await addAgentDataPageBlock({
      turn: _turn({ activeDataPageId: "d-open" }),
      cards: [],
      request: { dataPage: "current", block: { kind: "Map", mapId: MAP_ID } },
    });
    expect(rpcNet).toEqual({ kind: "network_error" });

    readChatMapMock.mockResolvedValueOnce({
      kind: "ready",
      map: { id: MAP_ID, name: "Origins" },
    });
    loadCandidatesMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    const namedNet = await addAgentDataPageBlock({
      turn: _turn({}),
      cards: [],
      request: { dataPage: "Ops", block: { kind: "Map", mapId: MAP_ID } },
    });
    expect(namedNet).toEqual({ kind: "network_error" });
  });
});
