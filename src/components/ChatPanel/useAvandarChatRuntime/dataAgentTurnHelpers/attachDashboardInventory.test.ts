import { afterEach, describe, expect, it, vi } from "vitest";
import { HostedAnswerText } from "$/agent/HostedAnswerText/HostedAnswerText";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { dashboardEditCopy } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/dashboardEditCopy";
import {
  activateDashboardRenameLocale,
  createAgentDashboardRenameReply,
  readColdDashboardRenameReply,
} from "./__tests__/dashboardRenameHistory.fixtures";
import { loadWorkspaceDashboardCandidates } from "@/clients/dashboards/agentDashboards/agentDashboards";
import { addAgentDashboardBlock } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/addAgentDashboardBlock";
import { createDashboardTokenAllocator } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/dashboardSnapshot/dashboardSnapshot";
import { buildAgentTurnInputs } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs";
import { askConversationDataAgent } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/dataAgentTurnHelpers";
import { createSqlPlaceholderVault } from "@/lib/agent/dataAgent/pagePrivacy/SqlPlaceholderVault";
import { upgradeAvaPageData } from "@/views/DashboardApp/AvaPage/utils/upgradeAvaPageData";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  DataAgentConversation,
  DataAgentTurnOptions,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";

vi.mock("@/clients/dashboards/agentDashboards/agentDashboards", () => {
  return {
    canEditDashboard: vi.fn().mockResolvedValue(true),
    loadWorkspaceDashboardCandidates: vi.fn().mockResolvedValue([]),
  };
});

vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return { AnalyticsClient: { logEvent: vi.fn().mockResolvedValue(undefined) } };
});

afterEach(async () => activateDashboardRenameLocale("en"));

function _makeTurn(content: string): DataAgentTurnOptions {
  return {
    apiMessages: [{ __type: "ChatClientMessage", role: "user", content }],
    workspaceId: "ws-1" as Workspace.Id,
    currentUser: undefined,
    chatGeneration: 1,
    parseSqlRef: { current: (() => {}) as never },
    dataExplorerDispatch: {} as never,
    chatPanelDispatch: createPartialDoubleForTest<DataAgentTurnOptions["chatPanelDispatch"]>({
      setPendingClarification: vi.fn(),
    }),
    copy: { chartNotBuilt: "Chart could not be built." },
  };
}

function _makeConversation(turn: DataAgentTurnOptions): DataAgentConversation {
  return {
    sqlVault: createSqlPlaceholderVault(),
    turnRef: { current: turn },
    allocateDashboardToken: createDashboardTokenAllocator(),
    results: [],
    resultsByTurn: [],
    dashboardCards: [],
    datasets: [],
    dataAgent: createPartialDoubleForTest<DataAgentConversation["dataAgent"]>({
      ask: vi.fn().mockResolvedValue({ text: "Done." }),
      agent: { abort: vi.fn(), state: { messages: [] } },
    }),
  };
}

describe("buildAgentTurnInputs per-turn dashboard inventory and hosted privacy", () => {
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
    const dashAId = "11111111-1111-4111-8111-111111111111";
    const dashBId = "22222222-2222-4222-8222-222222222222";
    const tileBRef = {
      __type: "GadgetRef" as const,
      gadgetType: "dashboard_tile" as const,
      gadgetId: dashBId,
      subId: "tile-1",
    };
    const turn1: DataAgentTurnOptions = {
      ..._makeTurn("Update the attached chart's dashboard"),
      pageContext: {
        app: "dashboard",
        dashboard: { id: dashAId, name: "Cases_Alice", tiles: [] },
      },
      dashboardEditor: {
        activeDashboardId: dashAId,
        route: { dashboardId: dashAId, epoch: 1 },
        getState: () => {
          return {
            activeDashboardId: dashAId,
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
    const conv = _makeConversation(turn1);

    const inputs1 = buildAgentTurnInputs({
      conversation: conv,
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
    expect(cards[0]?.candidates).toEqual([{ id: dashBId, name: "Cases_Alice" }]);

    // Turn 2 detaches tileB -> [dashboard 2] retires and fails closed.
    const turn2: DataAgentTurnOptions = {
      ..._makeTurn("Add to previous dashboard"),
      pageContext: turn1.pageContext,
    };
    conv.turnRef.current = turn2;
    buildAgentTurnInputs({
      conversation: conv,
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
    conv.turnRef.current = turn3;
    const inputs3 = buildAgentTurnInputs({
      conversation: conv,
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
      conversation: conv,
      datasets: [],
      pageContext: {
        app: "dashboard",
        dashboard: { id: dashAId, name: "Cases_Alice", tiles: [] },
      },
      turn: turn1,
      privacy: "device",
    });
    expect(offline.blocks.pageBlock).toContain('"Cases_Alice"');
  });

  it("keeps an earlier dashboard mention readable in a cold recap without authorizing its alias", async () => {
    const ref = { gadgetType: "dashboard" as const, gadgetId: "11111111-1111-4111-8111-111111111111", subId: null };
    const token = ChatMentionToken.buildToken(ref);
    const turn = _makeTurn("Add a heading to it");
    turn.apiMessages = [
      { __type: "ChatClientMessage", role: "user", content: `Inspect ${token}` },
      { __type: "ChatClientMessage", role: "assistant", content: "Done." },
      ...turn.apiMessages,
    ];
    turn.gadgetContext = {
      attachedRefs: [],
      contexts: new Map([[ChatMentionToken.buildRefKey(ref), {
        kind: "dashboard", ref, name: "Cases_Alice", tiles: [],
      }]]),
    };
    const conversation = _makeConversation(turn);
    let targetOutcome: unknown;
    const ask = vi.fn(async (_prompt: string) => {
      targetOutcome = await addAgentDashboardBlock({
        turn,
        cards: conversation.dashboardCards,
        request: { dashboard: "[dashboard 1]", block: { kind: "HeadingBlock", text: "Notes" } },
      });
      return { text: "Done." };
    });
    conversation.dataAgent.ask = createPartialDoubleForTest<DataAgentConversation["dataAgent"]["ask"]>(ask);
    await askConversationDataAgent({
      conversations: new Map(),
      turn,
      createConversation: async () => conversation,
      buildTurnInputs: (current, context) => buildAgentTurnInputs({
        conversation: current, datasets: [], pageContext: undefined,
        turn, privacy: "hosted", isNewConversation: context?.isNew,
      }),
    });
    const prompt = ask.mock.calls[0]?.[0];
    expect(prompt).toContain('User: Inspect @"[dashboard 1]"');
    expect(prompt).not.toContain("Cases_Alice");
    expect(targetOutcome).toEqual({ kind: "not_found" });
    expect(conversation.dashboardCards).toHaveLength(0);
    expect(conversation.dashboardAliases?.activeByAlias.size).toBe(0);
    expect(turn.gadgetContext.contexts?.size).toBe(1);
  });

  it("resolves an offline literal alias-shaped dashboard name through the real edit router", async () => {
    const turn = _makeTurn("Add a heading to the named dashboard");
    turn.pageContext = {
      app: "dashboard",
      dashboard: { id: "literal-dashboard", name: "[dashboard 1]", tiles: [] },
    };
    const cards: DataAgentConversation["dashboardCards"] = [];
    expect(await addAgentDashboardBlock({
      turn, cards,
      request: { dashboard: "[dashboard 1]", block: { kind: "HeadingBlock", text: "Notes" } },
    })).toEqual({ kind: "card_shown" });
    expect(cards[0]?.candidates).toEqual([{ id: "literal-dashboard", name: "[dashboard 1]" }]);
  });

  it("offers both alias and literal targets without delivering to the open editor", async () => {
    const turn = _makeTurn('Add a heading to "[dashboard 1]"');
    const queuePendingEdit = vi.fn();
    turn.pageContext = {
      app: "dashboard", dashboard: { id: "alias-A", name: "Cases_Alice", tiles: [] },
    };
    turn.dashboardEditor = createPartialDoubleForTest<DataAgentTurnOptions["dashboardEditor"]>({
      activeDashboardId: "alias-A",
      route: { dashboardId: "alias-A", epoch: 1 },
      dispatch: { queuePendingEdit },
      getState: () => ({ editorData: { root: { props: {} }, content: [] } }),
    });
    vi.mocked(loadWorkspaceDashboardCandidates).mockResolvedValueOnce([
      { id: "alias-A", name: "Cases_Alice" },
      { id: "literal-B", name: "[dashboard 1]" },
    ]);
    const conversation = _makeConversation(turn);
    buildAgentTurnInputs({
      conversation, turn, datasets: [], pageContext: turn.pageContext, privacy: "hosted",
    });
    const cards: DataAgentConversation["dashboardCards"] = [];
    expect(await addAgentDashboardBlock({
      turn, cards,
      request: { dashboard: "[dashboard 1]", block: { kind: "HeadingBlock", text: "Notes" } },
    })).toEqual({ kind: "card_shown" });
    expect(cards[0]?.candidates).toEqual([
      { id: "alias-A", name: "Cases_Alice" },
      { id: "literal-B", name: "[dashboard 1]" },
    ]);
    expect(queuePendingEdit).not.toHaveBeenCalled();
  });

  it.each([
    { locale: "es" as const, title: "Cases_Alice", outcome: "added_to_editor" as const, copyOutcome: "applied" as const },
    { locale: "es" as const, title: "Cases_Alice", outcome: "card_shown" as const, copyOutcome: "pending" as const },
    { locale: "es" as const, title: "Cases_Alice", outcome: "unchanged" as const, copyOutcome: "unchanged" as const },
    { locale: "en" as const, title: 'Cases "Alice"', outcome: "added_to_editor" as const, copyOutcome: "applied" as const },
    { locale: "en" as const, title: "[dashboard]", outcome: "unchanged" as const, copyOutcome: "unchanged" as const },
  ])("keeps $locale $outcome rename titles out of stored cold recap payloads", async ({ locale, title, outcome, copyOutcome }) => {
    await activateDashboardRenameLocale(locale);
    const { result } = await createAgentDashboardRenameReply({ title, outcome });
    const displayed = dashboardEditCopy({ kind: "rename", title, outcome: copyOutcome });
    const safe = dashboardEditCopy({ kind: "rename", title: "[dashboard]", outcome: copyOutcome });
    expect(result.content).toEqual([{ type: "text", text: displayed }]);
    expect(displayed).toContain(title);
    if (locale === "es") {
      expect(displayed).toMatch(/panel/);
    }
    expect.soft(HostedAnswerText.getModelText({ text: displayed, metadata: result.metadata })).toBe(safe);
    expect.soft(result.metadata?.custom?.hostedText).toBe(safe);
    expect(JSON.stringify(result.metadata ?? {})).not.toContain("Alice");
    if (locale === "es") {
      await activateDashboardRenameLocale("en");
    }
    const cold = await readColdDashboardRenameReply(result);
    expect(cold.prompt).toBe(`Earlier in this conversation:\nUser: Rename this dashboard\nAssistant: ${safe}\n\nSummarize earlier change`);
    expect(cold.prompt).not.toContain("Alice");
  });

  it.each([
    { locale: "es" as const, title: "Cases_Alice" },
    { locale: "en" as const, title: 'Cases "Alice"' },
  ])("masks display-only $locale rename history from its live copy template", async ({ locale, title }) => {
    await activateDashboardRenameLocale(locale);
    const turn = _makeTurn("Summarize earlier change");
    const inputs = buildAgentTurnInputs({
      conversation: _makeConversation(turn), turn, datasets: [], pageContext: undefined, privacy: "hosted",
    });
    expect(inputs.maskAssistantText(dashboardEditCopy({ kind: "rename", title, outcome: "applied" })))
      .toBe(dashboardEditCopy({ kind: "rename", title: "[dashboard]", outcome: "applied" }));
  });

  it("bounds legacy cross-locale display-only history to names known on the device", async () => {
    await activateDashboardRenameLocale("es");
    const legacy = dashboardEditCopy({ kind: "rename", title: "Cases_Alice", outcome: "applied" });
    await activateDashboardRenameLocale("en");
    const turn = _makeTurn("Summarize earlier change");
    const conversation = _makeConversation(turn);
    const unknown = buildAgentTurnInputs({
      conversation, turn, datasets: [], pageContext: undefined, privacy: "hosted",
    });
    expect(unknown.maskAssistantText(legacy)).toContain("Cases_Alice");
    const known = buildAgentTurnInputs({
      conversation, turn, datasets: [], privacy: "hosted",
      pageContext: { app: "dashboard", dashboard: { id: "known-A", name: "Cases_Alice", tiles: [] } },
    });
    expect(known.maskAssistantText(legacy)).not.toContain("Alice");
  });
});
