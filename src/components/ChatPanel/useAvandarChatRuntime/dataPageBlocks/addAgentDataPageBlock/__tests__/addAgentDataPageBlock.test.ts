import { beforeEach, describe, expect, it, vi } from "vitest";
import { addAgentDataPageBlock } from "@/components/ChatPanel/useAvandarChatRuntime/dataPageBlocks/addAgentDataPageBlock/addAgentDataPageBlock";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import type { AgentDataPageBlockData } from "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/AgentDataPageBlock";
import type { DataAgentTurnOptions } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";

const {
  getByIdMock,
  loadCandidatesMock,
  canEditMock,
  canEditWorkspaceDataPageMock,
  readChatMapMock,
} = vi.hoisted(() => {
  return {
    getByIdMock: vi.fn(),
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

vi.mock("@/clients/dataPages/DataPageClient/DataPageClient", () => {
  return {
    DataPageClient: { getById: getByIdMock },
  };
});

vi.mock("@/clients/maps/readChatMap/readChatMap", () => {
  return { readChatMap: readChatMapMock };
});

vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return { AnalyticsClient: { logEvent: vi.fn() } };
});

const HEADING = { kind: "HeadingBlock", text: "Deaths" } as const;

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

function _turnWithMention(): DataAgentTurnOptions {
  return _turn({
    gadgetContext: {
      attachedRefs: [],
      contexts: new Map([
        [
          "data_page:d-mention",
          {
            kind: "data_page",
            ref: {
              gadgetType: "data_page",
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
}

describe("addAgentDataPageBlock", () => {
  beforeEach(() => {
    getByIdMock.mockReset().mockImplementation(async ({ id }) => {
      return {
        id,
        workspaceId: "ws-1",
        config: { content: [] },
      };
    });
  });

  it.each([
    { config: {}, kind: "no_current", ids: [] },
    { config: { content: [] }, kind: "card_shown", ids: ["d-open"] },
  ])(
    "offers only a legacy current page for editing through a card ($kind)",
    async ({ config, kind, ids }) => {
      canEditMock.mockResolvedValue(true);
      getByIdMock.mockResolvedValue({
        id: "d-open",
        workspaceId: "ws-1",
        config,
      });
      const cards: AgentDataPageBlockData[] = [];

      const result = await addAgentDataPageBlock({
        turn: _turn({ dataPageEditor: undefined }),
        cards,
        request: { dataPage: "current", block: HEADING },
      });

      expect(result).toEqual({ kind });
      expect(
        cards.flatMap((card) => {
          return card.candidates.map((page) => {
            return page.id;
          });
        }),
      ).toEqual(ids);
    },
  );

  it.each([
    HEADING,
    { kind: "Map", mapId: "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa" } as const,
  ])(
    "skips a new-format mention for a same-named legacy $kind destination",
    async (block) => {
      canEditMock.mockResolvedValue(true);
      canEditWorkspaceDataPageMock.mockResolvedValue(true);
      readChatMapMock.mockResolvedValue({
        kind: "ready",
        map: { id: "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa", name: "Origins" },
      });
      getByIdMock.mockResolvedValue({
        id: "d-mention",
        workspaceId: "ws-1",
        config: "{}",
      });
      loadCandidatesMock.mockResolvedValue([
        { id: "d-legacy", name: "Mortality" },
      ]);
      const cards: AgentDataPageBlockData[] = [];

      const result = await addAgentDataPageBlock({
        turn: _turnWithMention(),
        cards,
        request: { dataPage: "Mortality", block },
      });

      expect(result).toEqual({ kind: "card_shown" });
      expect(cards[0]?.candidates).toEqual([
        { id: "d-legacy", name: "Mortality" },
      ]);
    },
  );

  it("queues a block for the open editor unsaved", async () => {
    canEditMock.mockResolvedValue(true);
    const turn = _turn({});
    const cards: AgentDataPageBlockData[] = [];

    await expect(
      addAgentDataPageBlock({
        turn,
        cards,
        request: { dataPage: "current", block: HEADING },
      }),
    ).resolves.toEqual({ kind: "added_to_editor" });
    expect(
      turn.dataPageEditor?.dispatch.queuePendingBlock,
    ).toHaveBeenCalledWith(expect.objectContaining({ dataPageId: "d-open" }));
    expect(cards).toEqual([]);
  });

  it("does not queue a block if the run stops during the permission check", async () => {
    const permission = Promise.withResolvers<boolean>();
    canEditMock.mockReturnValueOnce(permission.promise);
    const controller = new AbortController();
    const turn = _turn({});
    const cards: AgentDataPageBlockData[] = [];
    const adding = addAgentDataPageBlock({
      turn,
      cards,
      request: {
        dataPage: "current",
        block: HEADING,
        signal: controller.signal,
      },
    });

    controller.abort();
    permission.resolve(true);

    await expect(adding).rejects.toMatchObject({ name: "AbortError" });
    expect(
      turn.dataPageEditor?.dispatch.queuePendingBlock,
    ).not.toHaveBeenCalled();
    expect(cards).toEqual([]);
  });

  it("adds a card for a workspace dashboard by name", async () => {
    canEditMock.mockResolvedValue(true);
    loadCandidatesMock.mockResolvedValue([
      { id: "d-mortality", name: "Mortality", chartCount: 2 },
    ]);
    const cards: AgentDataPageBlockData[] = [];

    await expect(
      addAgentDataPageBlock({
        turn: _turn({}),
        cards,
        request: { dataPage: "Mortality", block: HEADING },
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
    const turn = _turnWithMention();
    const cards: AgentDataPageBlockData[] = [];

    await addAgentDataPageBlock({
      turn,
      cards,
      request: { dataPage: "Mortality", block: HEADING },
    });

    expect(loadCandidatesMock).not.toHaveBeenCalled();
    expect(cards[0]?.candidates[0]?.id).toBe("d-mention");
  });

  it("finds nothing for an unknown name", async () => {
    canEditMock.mockResolvedValue(true);
    loadCandidatesMock.mockResolvedValue([]);

    await expect(
      addAgentDataPageBlock({
        turn: _turn({}),
        cards: [],
        request: { dataPage: "Budget", block: HEADING },
      }),
    ).resolves.toEqual({ kind: "not_found" });
  });

  describe("when the agent names a dashboard twice in one turn", () => {
    function _ask({
      turn,
      dataPage,
    }: {
      turn: DataAgentTurnOptions;
      dataPage: string;
    }) {
      return addAgentDataPageBlock({
        turn,
        cards: [],
        request: { dataPage, block: HEADING },
      });
    }

    it("loads the workspace's dashboards once", async () => {
      canEditMock.mockResolvedValue(true);
      loadCandidatesMock.mockReset();
      loadCandidatesMock.mockResolvedValue([
        { id: "d-mortality", name: "Mortality" },
      ]);
      const turn = _turn({});

      await expect(_ask({ turn, dataPage: "Budget" })).resolves.toEqual({
        kind: "not_found",
      });
      await expect(_ask({ turn, dataPage: "Mortality" })).resolves.toEqual({
        kind: "card_shown",
      });

      expect(loadCandidatesMock).toHaveBeenCalledTimes(1);
    });

    it("loads them again on the next turn", async () => {
      canEditMock.mockResolvedValue(true);
      loadCandidatesMock.mockReset();
      loadCandidatesMock.mockResolvedValue([]);

      await _ask({ turn: _turn({}), dataPage: "Budget" });
      await _ask({ turn: _turn({}), dataPage: "Budget" });

      expect(loadCandidatesMock).toHaveBeenCalledTimes(2);
    });

    it("loads again after a load failed", async () => {
      canEditMock.mockResolvedValue(true);
      loadCandidatesMock.mockReset();
      loadCandidatesMock
        .mockRejectedValueOnce(new Error("offline"))
        .mockResolvedValue([{ id: "d-mortality", name: "Mortality" }]);
      const turn = _turn({});

      await expect(_ask({ turn, dataPage: "Mortality" })).rejects.toThrow(
        "offline",
      );
      await expect(_ask({ turn, dataPage: "Mortality" })).resolves.toEqual({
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

      await addAgentDataPageBlock({
        turn: _turn({}),
        cards: [],
        request: { dataPage: "current", block: HEADING },
      });

      expect(AnalyticsClient.logEvent).toHaveBeenCalledTimes(1);
      expect(AnalyticsClient.logEvent).toHaveBeenCalledWith({
        event: "data_page.block_added_via_chat",
        workspaceId: "ws-1",
        app: "data_pages",
        payload: {
          blockKind: "HeadingBlock",
          dataPageId: "d-open",
          blockCountAfter: 3,
        },
      });
    });

    it("logs nothing when the block goes on a card", async () => {
      canEditMock.mockResolvedValue(true);
      loadCandidatesMock.mockResolvedValue([
        { id: "d-mortality", name: "Mortality" },
      ]);

      await addAgentDataPageBlock({
        turn: _turn({}),
        cards: [],
        request: { dataPage: "Mortality", block: HEADING },
      });

      expect(AnalyticsClient.logEvent).not.toHaveBeenCalled();
    });
  });
});
