import "./agentTurnDashboardHelpers.setup";
import { describe, expect, it, vi } from "vitest";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { addAgentDashboardBlock } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/addAgentDashboardBlock/addAgentDashboardBlock";
import { buildAgentTurnInputs } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs/buildAgentTurnInputs";
import { upgradeAvaPageData } from "@/views/DashboardApp/AvaPage/utils/upgradeAvaPageData";
import {
  makeInventoryTurn as _makeTurn,
  makeInventoryConversation as _makeConversation,
} from "./agentTurnDashboardHelpers.fixtures";
import type { DataAgentTurnOptions } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";

describe("buildAgentTurnInputs per-turn dashboard inventory and hosted privacy", () => {
  it.each(["hosted", "device"] as const)(
    "matches an alias-shaped heading against the raw latest %s question",
    (privacy) => {
      const turn = _makeTurn("Add after [dashboard 1]");
      buildAgentTurnInputs({
        conversation: _makeConversation(turn),
        turn,
        datasets: [],
        privacy,
        isNewConversation: true,
        pageContext: {
          app: "dashboard",
          dashboard: { id: "d-1", name: "Open dashboard", tiles: [] },
        },
        localDashboard: {
          dashboardId: "d-1",
          data: upgradeAvaPageData({
            root: { props: { title: "Open dashboard" } },
            content: [
              {
                type: "HeadingBlock",
                props: { id: "heading-1", text: "[dashboard 1]" },
              },
            ],
          }),
        },
      });
      expect(turn.dashboardSnapshot?.inventory.items[0]?.match).toEqual({
        start: 10,
        end: 23,
      });
      expect(turn.dashboardSnapshot?.anchors.get("b1")?.anchorId).toBe(
        "heading-1",
      );
    },
  );

  it("allocates fresh non-recycled inventory tokens across turns without leaking saved text", () => {
    const turn1 = _makeTurn("Add after Summary");
    const turn2 = _makeTurn("Add before Summary");
    const conversation = _makeConversation(turn1);
    const localDashboard = {
      dashboardId: "d-1",
      data: upgradeAvaPageData({
        root: { props: { title: "Overview" } },
        content: [
          {
            type: "HeadingBlock",
            props: { id: "live-heading", text: "Summary SECRET_HEADING" },
          },
        ],
      }),
    };
    const pageContext = {
      app: "dashboard" as const,
      dashboard: { id: "d-1", name: "Overview", tiles: [] },
    };

    const first = buildAgentTurnInputs({
      conversation,
      datasets: [],
      pageContext,
      localDashboard,
      turn: turn1,
      privacy: "hosted",
    });
    conversation.turnRef.current = turn2;
    const second = buildAgentTurnInputs({
      conversation,
      datasets: [],
      pageContext,
      localDashboard,
      turn: turn2,
      privacy: "hosted",
    });

    expect(first.hasFreshInventory).toBe(true);
    expect(second.hasFreshInventory).toBe(true);
    expect(first.blocks.pageBlock).toContain("b1: #1 heading");
    expect(second.blocks.pageBlock).toContain("b2: #1 heading");
    expect(second.blocks.pageBlock).not.toContain("b1:");
    expect(first.blocks.pageBlock).not.toContain("SECRET_HEADING");
    expect(first.blocks.pageBlock).toContain("[dashboard 1]");
    expect(turn1.dashboardSnapshot?.anchors.get("b1")?.anchorId).toBe(
      "live-heading",
    );
    expect(turn2.dashboardSnapshot?.anchors.get("b2")?.anchorId).toBe(
      "live-heading",
    );
    expect(turn2.dashboardSnapshot?.anchors.get("b1")).toBeUndefined();
  });

  it("redacts SQL once per turn and masks unproven hosted names with zero storage or vault history", () => {
    const turn = _makeTurn("Add after Summary");
    const conversation = _makeConversation(turn);
    const redactSpy = vi.spyOn(conversation.sqlVault, "redact");
    const titleMaskRef: { current: ((text: string) => string) | undefined } = {
      current: undefined,
    };
    turn.titleMaskRef = titleMaskRef;
    const localDashboard = {
      dashboardId: "d-1",
      data: upgradeAvaPageData({
        root: { props: { title: "Cases_Alice Q3" } },
        content: [
          {
            type: "HeadingBlock",
            props: { id: "live-heading", text: "Summary" },
          },
        ],
      }),
    };
    const pageContext = {
      app: "dashboard" as const,
      dashboard: {
        id: "d-1",
        name: "Cases_Alice Q3",
        tiles: [
          {
            title: "Chart",
            chartType: "bar",
            sql: `SELECT * FROM "t0" WHERE "patient_name" = 'Alice'`,
          },
        ],
      },
    };

    const inputs = buildAgentTurnInputs({
      conversation,
      datasets: [],
      pageContext,
      localDashboard,
      turn,
      privacy: "hosted",
    });

    expect(redactSpy).toHaveBeenCalledTimes(1);
    expect(inputs.blocks.pageBlock).toContain("[dashboard 1]");
    expect(inputs.blocks.pageBlock).not.toContain("Alice");
    expect(
      inputs.maskAssistantText('Renamed this dashboard to "Cases_Alice Q3".'),
    ).not.toContain("Alice");
    expect(titleMaskRef.current?.("Cases_Alice Q3 summary")).not.toContain(
      "Alice",
    );
  });

  it("allocates distinct ID-keyed tokens for equal names, resolves tile-only targets, and retires detached tokens", async () => {
    const dashboardAId = "11111111-1111-4111-8111-111111111111";
    const dashboardBId = "22222222-2222-4222-8222-222222222222";
    const tileBRef = {
      __type: "GadgetRef" as const,
      gadgetType: "dashboard_tile" as const,
      gadgetId: dashboardBId,
      subId: "tile-1",
    };
    const turn1: DataAgentTurnOptions = {
      ..._makeTurn("Update the attached chart's dashboard"),
      pageContext: {
        app: "dashboard",
        dashboard: { id: dashboardAId, name: "Cases_Alice", tiles: [] },
      },
      dashboardEditor: {
        activeDashboardId: dashboardAId,
        route: { dashboardId: dashboardAId, epoch: 1 },
        getState: () => {
          return {
            activeDashboardId: dashboardAId,
            editorData: undefined,
            hasUnsavedChanges: false,
            editorRevision: 0,
            appendedBlockIds: [],
            pendingBlocks: [],
            pendingEdits: [],
            editReceipts: {},
          };
        },
        dispatch: {
          setEditorRoute: vi.fn(),
          setActiveDashboard: vi.fn(),
          queuePendingBlock: vi.fn(),
          queuePendingEdit: vi.fn(),
          cancelPendingEdit: vi.fn(),
          updateEditorData: vi.fn(),
          markSaved: vi.fn(),
          noteExplicitSaveAttempt: vi.fn(),
          markSaveFailed: vi.fn(),
        },
      },
      gadgetContext: {
        attachedRefs: [tileBRef],
        contexts: new Map([
          [
            ChatMentionToken.buildRefKey(tileBRef),
            {
              kind: "dashboard_tile" as const,
              ref: tileBRef,
              dashboardName: "Cases_Alice",
              tile: { title: "Trend", chartType: "line", sql: "" },
            },
          ],
        ]),
      },
    };
    const conversation = _makeConversation(turn1);

    const inputs1 = buildAgentTurnInputs({
      conversation,
      datasets: [],
      pageContext: turn1.pageContext,
      turn: turn1,
      privacy: "hosted",
    });

    // Distinct IDs with identical names get distinct tokens without leaking.
    const serialized = JSON.stringify(inputs1.blocks);
    expect(serialized).not.toContain("Alice");
    expect(inputs1.blocks.pageBlock).toContain("[dashboard 1]");
    expect(inputs1.blocks.attachedBlock).toContain("[dashboard 2]");

    // Targeting [dashboard 2] shows a card for dashB, never editing dashA.
    const cards: Parameters<typeof addAgentDashboardBlock>[0]["cards"] = [];
    const outcomeB = await addAgentDashboardBlock({
      turn: turn1,
      cards,
      request: {
        dashboard: "[dashboard 2]",
        block: { kind: "HeadingBlock", text: "Notes" },
      },
    });
    expect(outcomeB).toEqual({ kind: "card_shown" });
    expect(cards).toHaveLength(1);
    expect(cards[0]?.candidates).toEqual([
      { id: dashboardBId, name: "Cases_Alice" },
    ]);

    // Turn 2 detaches tileB -> [dashboard 2] retires and fails closed.
    const turn2: DataAgentTurnOptions = {
      ..._makeTurn("Add to previous dashboard"),
      pageContext: turn1.pageContext,
    };
    conversation.turnRef.current = turn2;
    buildAgentTurnInputs({
      conversation,
      datasets: [],
      pageContext: turn2.pageContext,
      turn: turn2,
      privacy: "hosted",
    });
    const retiredOutcome = await addAgentDashboardBlock({
      turn: turn2,
      cards: [],
      request: {
        dashboard: "[dashboard 2]",
        block: { kind: "HeadingBlock", text: "Notes" },
      },
    });
    expect(retiredOutcome).toEqual({ kind: "not_found" });

    // Resumed turn with no dashboard in scope still masks rename history.
    const turn3 = _makeTurn("Summarize earlier changes");
    conversation.turnRef.current = turn3;
    const inputs3 = buildAgentTurnInputs({
      conversation,
      datasets: [],
      pageContext: { app: "data-explorer" },
      turn: turn3,
      privacy: "hosted",
    });
    expect(
      inputs3.maskAssistantText('Renamed this dashboard to "Secret Patient".'),
    ).not.toContain("Secret Patient");

    // Offline / device mode preserves local names verbatim.
    const offline = buildAgentTurnInputs({
      conversation,
      datasets: [],
      pageContext: {
        app: "dashboard",
        dashboard: { id: dashboardAId, name: "Cases_Alice", tiles: [] },
      },
      turn: turn1,
      privacy: "device",
    });
    expect(offline.blocks.pageBlock).toContain('"Cases_Alice"');
  });
});
