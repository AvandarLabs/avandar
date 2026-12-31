import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { addAgentDataPageBlock } from "@/components/ChatPanel/useAvandarChatRuntime/dataPageBlocks/addAgentDataPageBlock/addAgentDataPageBlock";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import type { AgentDataPageBlockData } from "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/AgentDataPageBlock";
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

const M1 = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
const MAP = { kind: "Map", mapId: M1 } as const;

/** The open editor, showing two blocks of the open data page. */
const EDITOR_STATE = {
  activeDataPageId: "d-open",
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
      app: "data_page",
      dataPage: { id: "d-open", name: "COVID 2022", tiles: [] },
    },
    dataPageEditor: {
      activeDataPageId: "d-open",
      dispatch: { queuePendingBlock: vi.fn() },
      getState: () => {
        return EDITOR_STATE;
      },
    },
    ...overrides,
  } as DataAgentTurnOptions;
}

describe("addAgentDataPageBlock maps", () => {
  describe("Map access and placement checks", () => {
    const READY_MAP = {
      kind: "ready" as const,
      map: { id: M1, name: "Origins" },
    };

    beforeEach(() => {
      vi.clearAllMocks();
      canEditMock.mockResolvedValue(true);
      canEditWorkspaceDataPageMock.mockResolvedValue(true);
      readChatMapMock.mockResolvedValue(READY_MAP);
    });

    it("rejects offline Map placement before loading dashboard targets", async () => {
      const turn = _turn({ isOffline: true });
      const cards: AgentDataPageBlockData[] = [];
      const outcome = await addAgentDataPageBlock({
        turn,
        cards,
        request: { dataPage: "Mortality", block: MAP },
      });

      expect(outcome).toEqual({ kind: "map_unavailable" });
      expect(readChatMapMock).not.toHaveBeenCalled();
      expect(loadCandidatesMock).not.toHaveBeenCalled();
      expect(cards).toEqual([]);
      expect(AnalyticsClient.logEvent).not.toHaveBeenCalled();
    });

    it("places a verified Map in an open editor", async () => {
      const turn = _turn({});
      const cards: AgentDataPageBlockData[] = [];

      await expect(
        addAgentDataPageBlock({
          turn,
          cards,
          request: { dataPage: "current", block: MAP },
        }),
      ).resolves.toEqual({ kind: "added_to_editor" });
      expect(
        turn.dataPageEditor?.dispatch.queuePendingBlock,
      ).toHaveBeenCalledTimes(1);
      expect(readChatMapMock).toHaveBeenCalledTimes(1);
      expect(canEditWorkspaceDataPageMock).toHaveBeenCalledTimes(1);
      expect(AnalyticsClient.logEvent).toHaveBeenCalledTimes(1);
    });

    it("shows a pending card for a verified Map on another dashboard", async () => {
      const cards: AgentDataPageBlockData[] = [];
      loadCandidatesMock.mockResolvedValue([
        { id: "d-other", name: "Mortality" },
      ]);
      await expect(
        addAgentDataPageBlock({
          turn: _turn({}),
          cards,
          request: { dataPage: "Mortality", block: MAP },
        }),
      ).resolves.toEqual({ kind: "card_shown" });
      expect(cards).toHaveLength(1);
      expect(cards[0]?.block).toEqual(MAP);
    });

    it("fails closed when map access is revoked before the placement recheck", async () => {
      readChatMapMock.mockResolvedValueOnce({ kind: "unavailable" });
      const turn = _turn({});

      await expect(
        addAgentDataPageBlock({
          turn,
          cards: [],
          request: { dataPage: "current", block: MAP },
        }),
      ).resolves.toEqual({ kind: "map_unavailable" });
      expect(
        turn.dataPageEditor?.dispatch.queuePendingBlock,
      ).not.toHaveBeenCalled();
      expect(AnalyticsClient.logEvent).not.toHaveBeenCalled();
    });

    it("returns not_found when the named dashboard is outside the workspace", async () => {
      canEditWorkspaceDataPageMock.mockResolvedValue(false);
      loadCandidatesMock.mockResolvedValue([
        { id: "d-foreign", name: "Foreign" },
      ]);
      await expect(
        addAgentDataPageBlock({
          turn: _turn({}),
          cards: [],
          request: { dataPage: "Foreign", block: MAP },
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
        dataPageEditor: createPartialDoubleForTest<
          NonNullable<DataAgentTurnOptions["dataPageEditor"]>
        >({
          activeDataPageId: "d-open",
          dispatch: { queuePendingBlock: vi.fn() },
          getState: () => {
            return { ...EDITOR_STATE, activeDataPageId: liveEditorId };
          },
        }),
      });

      await expect(
        addAgentDataPageBlock({
          turn,
          cards: [],
          request: { dataPage: "current", block: MAP },
        }),
      ).resolves.toEqual({ kind: "no_current" });
      expect(
        turn.dataPageEditor?.dispatch.queuePendingBlock,
      ).not.toHaveBeenCalled();
    });

    it("returns stale when the turn becomes stale during the access check", async () => {
      let stale = false;
      canEditWorkspaceDataPageMock.mockImplementationOnce(async () => {
        stale = true;
        return true;
      });
      const turn = _turn({
        isStale: () => {
          return stale;
        },
      });
      const staleOutcome = await addAgentDataPageBlock({
        turn,
        cards: [],
        request: { dataPage: "current", block: MAP },
      });
      expect(staleOutcome).toEqual({ kind: "stale" });
      expect(
        turn.dataPageEditor?.dispatch.queuePendingBlock,
      ).not.toHaveBeenCalled();
    });
  });
});
