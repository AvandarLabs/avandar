import { beforeEach, describe, expect, it, vi } from "vitest";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { addAgentDashboardBlock } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/addAgentDashboardBlock";
import { createTurnOptions } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/__tests__/dataAgentTurnHelpers.fixtures";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import type { AgentDashboardBlockData } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import type { DataAgentTurnOptions } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
import type { DashboardEditorAppState } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";

const { loadCandidatesMock, canEditMock } = vi.hoisted(() => {
  return { loadCandidatesMock: vi.fn(), canEditMock: vi.fn() };
});

vi.mock("@/clients/dashboards/agentDashboards/agentDashboards", () => {
  return {
    loadWorkspaceDashboardCandidates: loadCandidatesMock,
    canEditDashboard: canEditMock,
  };
});

vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return { AnalyticsClient: { logEvent: vi.fn() } };
});

const HEADING = { kind: "HeadingBlock", text: "Deaths" } as const;

/** The open editor, showing two blocks of the open dashboard. */
const EDITOR_STATE = createPartialDoubleForTest<DashboardEditorAppState>({
  activeDashboardId: "d-open",
  editorData: {
    content: [
      { type: "Card", props: { id: "block-1", content: [], title: "First" } },
      { type: "Card", props: { id: "block-2", content: [], title: "Second" } },
    ],
  },
});

function _turn(overrides: Partial<DataAgentTurnOptions>): DataAgentTurnOptions {
  return {
    ...createTurnOptions(),
    apiMessages: [
      {
        __type: "ChatClientMessage",
        role: "user",
        content: "Add a heading to the current dashboard",
      },
    ],
    workspaceId: "ws-1" as DataAgentTurnOptions["workspaceId"],
    pageContext: {
      app: "dashboard",
      dashboard: { id: "d-open", name: "COVID 2022", tiles: [] },
    },
    dashboardEditor: {
      activeDashboardId: "d-open",
      dispatch: createPartialDoubleForTest<
        NonNullable<DataAgentTurnOptions["dashboardEditor"]>["dispatch"]
      >({ queuePendingBlock: vi.fn() }),
      getState: () => {
        return EDITOR_STATE;
      },
    },
    ...overrides,
  };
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
    const mentionedRef = {
      gadgetType: "dashboard" as const,
      gadgetId: "11111111-1111-4111-8111-111111111111",
      subId: null,
    };
    const turn = _turn({
      apiMessages: [
        {
          __type: "ChatClientMessage",
          role: "user",
          content: `Add a heading to ${ChatMentionToken.buildToken(mentionedRef)}`,
        },
      ],
      gadgetContext: {
        attachedRefs: [],
        contexts: new Map([
          [
            ChatMentionToken.buildRefKey(mentionedRef),
            {
              kind: "dashboard",
              ref: mentionedRef,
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
    expect(cards[0]?.candidates[0]?.id).toBe(mentionedRef.gadgetId);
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

      await expect(_ask({ turn, dashboard: "Mortality" })).resolves.toEqual({
        kind: "unavailable",
      });
      await expect(_ask({ turn, dashboard: "Mortality" })).resolves.toEqual({
        kind: "card_shown",
      });
    });
  });

  describe("placement, bridge delivery, and stale-turn guards", () => {
    it("requires the other dashboard open for relative placement", async () => {
      canEditMock.mockResolvedValue(true);
      loadCandidatesMock.mockResolvedValue([{ id: "d-other", name: "Other" }]);
      const cards: AgentDashboardBlockData[] = [];

      const result = await addAgentDashboardBlock({
        turn: _turn({
          turnId: "turn-0",
          dashboardSnapshot: {
            dashboardId: "d-open",
            turnId: "turn-0",
            inventory: {
              items: [
                { id: "b1", ordinal: 1, kind: "heading", label: "heading" },
              ],
              omitted: 0,
            },
            anchors: new Map([
              ["b1", { anchorId: "live-heading", ordinal: 1 }],
            ]),
          },
        }),
        cards,
        request: {
          dashboard: "Other",
          block: { ...HEADING, position: { after: "b1" } },
        },
      });

      expect(result).toEqual({ kind: "open_dashboard" });
      expect(cards).toHaveLength(0);
    });

    it("resolves an unsaved heading anchor and submits through the bridge", async () => {
      const submit = vi.fn().mockResolvedValue("applied");
      const turn = _turn({
        turnId: "turn-1",
        dashboardSnapshot: {
          dashboardId: "d-open",
          turnId: "turn-1",
          inventory: {
            items: [
              { id: "b1", ordinal: 1, kind: "heading", label: "heading" },
            ],
            omitted: 0,
          },
          anchors: new Map([["b1", { anchorId: "live-heading", ordinal: 1 }]]),
        },
        dashboardEditor: {
          activeDashboardId: "d-open",
          dispatch: { queuePendingBlock: vi.fn() } as never,
          getState: () => {
            return { editorData: { content: [] } } as never;
          },
          route: { dashboardId: "d-open", epoch: 3 },
          bridge: {
            getRoute: () => {
              return { dashboardId: "d-open", epoch: 3 };
            },
            submit,
          },
        },
      });

      const result = await addAgentDashboardBlock({
        turn,
        cards: [],
        request: {
          dashboard: "current",
          block: { ...HEADING, position: { after: "b1" } },
        },
      });

      expect(result).toEqual({ kind: "added_to_editor" });
      expect(submit).toHaveBeenCalledWith(
        expect.objectContaining({
          dashboardId: "d-open",
          epoch: 3,
          pendingId: "turn-1",
          edit: expect.objectContaining({
            kind: "insert",
            placement: {
              side: "after",
              anchorId: "live-heading",
              ordinal: 1,
            },
          }),
        }),
      );
    });

    it("drops superseded lookups without submitting", async () => {
      let current = true;
      const submit = vi.fn().mockResolvedValue("applied");
      canEditMock.mockImplementation(async () => {
        current = false;
        return true;
      });
      loadCandidatesMock.mockResolvedValue([{ id: "d-other", name: "Other" }]);
      const cards: AgentDashboardBlockData[] = [];

      const result = await addAgentDashboardBlock({
        turn: _turn({}),
        cards,
        request: { dashboard: "Other", block: HEADING },
        isCurrentTurn: () => {
          return current;
        },
      });

      expect(result).toEqual({ kind: "stale" });
      expect(submit).not.toHaveBeenCalled();
      expect(cards).toHaveLength(0);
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
});
