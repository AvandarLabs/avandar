import "./attachDashboardInventory.setup";
import { describe, expect, it, vi } from "vitest";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { loadWorkspaceDashboardCandidates } from "@/clients/dashboards/agentDashboards/agentDashboards";
import { addAgentDashboardBlock } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/addAgentDashboardBlock";
import { buildAgentTurnInputs } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs";
import { askConversationDataAgent } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/dataAgentTurnHelpers";
import {
  makeInventoryTurn as _makeTurn,
  makeInventoryConversation as _makeConversation,
} from "./attachDashboardInventory.fixtures";
import type {
  DataAgentConversation,
  DataAgentTurnOptions,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";

describe("buildAgentTurnInputs per-turn dashboard inventory and hosted privacy", () => {
  it("drops prior-turn name authority when its page closes without changing history shadows", () => {
    const ref = {
      gadgetType: "dashboard" as const,
      gadgetId: "same-dashboard",
      subId: null,
    };
    const gadgetContext = {
      attachedRefs: [ref],
      contexts: new Map([
        [
          ChatMentionToken.buildRefKey(ref),
          { kind: "dashboard" as const, ref, name: "Saved", tiles: [] },
        ],
      ]),
    };
    const turn = { ..._makeTurn("Use this dashboard"), gadgetContext };
    turn.apiMessages = [
      {
        __type: "ChatClientMessage",
        role: "assistant",
        content: "Earlier [dashboard 7]",
      },
      ...turn.apiMessages,
    ];
    const conversation = _makeConversation(turn);
    const first = buildAgentTurnInputs({
      conversation,
      turn,
      datasets: [],
      privacy: "hosted",
      pageContext: {
        app: "dashboard",
        dashboard: { id: ref.gadgetId, name: "Draft", tiles: [] },
      },
    });
    const shadowSet = conversation.dashboardAliases?.shadowedAliases;
    expect(first.unmaskReplyText?.("[dashboard 1]")).toBe("Draft");
    const nextTurn = {
      ..._makeTurn("Use the attached dashboard"),
      gadgetContext,
    };
    conversation.turnRef.current = nextTurn;
    conversation.hasCommittedInitialRecap = true;
    const second = buildAgentTurnInputs({
      conversation,
      turn: nextTurn,
      datasets: [],
      privacy: "hosted",
      pageContext: undefined,
    });
    expect(second.unmaskReplyText?.("[dashboard 1]")).toBe("Saved");
    expect(second.maskAssistantText("Draft versus Saved")).not.toMatch(
      /Draft|Saved/,
    );
    expect(conversation.dashboardAliases?.shadowedAliases).toBe(shadowSet);
    expect([...(shadowSet ?? [])]).toEqual(["[dashboard 7]"]);
  });

  it("keeps one immutable normalized history shadow set across subsequent turns", () => {
    const turn = _makeTurn("Add a heading");
    turn.apiMessages = [
      {
        __type: "ChatClientMessage",
        role: "assistant",
        content: "Earlier [ DASHBOARD 001 ] and [dashboard 2]",
      },
      ...turn.apiMessages,
    ];
    const conversation = _makeConversation(turn);
    buildAgentTurnInputs({
      conversation,
      turn,
      datasets: [],
      pageContext: undefined,
      privacy: "hosted",
    });
    const original = conversation.dashboardAliases?.shadowedAliases;
    expect([...(original ?? [])]).toEqual(["[dashboard 1]", "[dashboard 2]"]);
    conversation.hasCommittedInitialRecap = true;
    const followup = _makeTurn("Now [dashboard 99]");
    conversation.turnRef.current = followup;
    buildAgentTurnInputs({
      conversation,
      turn: followup,
      datasets: [],
      pageContext: undefined,
      privacy: "hosted",
    });
    expect(conversation.dashboardAliases?.shadowedAliases).toBe(original);
    expect([...(original ?? [])]).toEqual(["[dashboard 1]", "[dashboard 2]"]);
    expect(followup.isInitialConversationAsk).toBe(false);
  });

  it("keeps an earlier dashboard mention readable in a cold recap without authorizing its alias", async () => {
    const ref = {
      gadgetType: "dashboard" as const,
      gadgetId: "11111111-1111-4111-8111-111111111111",
      subId: null,
    };
    const token = ChatMentionToken.buildToken(ref);
    const turn = _makeTurn("Add a heading to it");
    turn.apiMessages = [
      {
        __type: "ChatClientMessage",
        role: "user",
        content: `Inspect ${token}`,
      },
      { __type: "ChatClientMessage", role: "assistant", content: "Done." },
      ...turn.apiMessages,
    ];
    turn.gadgetContext = {
      attachedRefs: [],
      contexts: new Map([
        [
          ChatMentionToken.buildRefKey(ref),
          {
            kind: "dashboard",
            ref,
            name: "Cases_Alice",
            tiles: [],
          },
        ],
      ]),
    };
    const conversation = _makeConversation(turn);
    let targetOutcome: unknown;
    const ask = vi.fn(async (_prompt: string) => {
      targetOutcome = await addAgentDashboardBlock({
        turn,
        cards: conversation.dashboardCards,
        request: {
          dashboard: "[dashboard 1]",
          block: { kind: "HeadingBlock", text: "Notes" },
        },
      });
      return { text: "Done." };
    });
    conversation.dataAgent.ask =
      createPartialDoubleForTest<DataAgentConversation["dataAgent"]["ask"]>(
        ask,
      );
    await askConversationDataAgent({
      conversations: new Map(),
      turn,
      createConversation: async () => {
        return conversation;
      },
      buildTurnInputs: (current, context) => {
        return buildAgentTurnInputs({
          conversation: current,
          datasets: [],
          pageContext: undefined,
          turn,
          privacy: "hosted",
          isNewConversation: context?.isNew,
        });
      },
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
    expect(
      await addAgentDashboardBlock({
        turn,
        cards,
        request: {
          dashboard: "[dashboard 1]",
          block: { kind: "HeadingBlock", text: "Notes" },
        },
      }),
    ).toEqual({ kind: "card_shown" });
    expect(cards[0]?.candidates).toEqual([
      { id: "literal-dashboard", name: "[dashboard 1]" },
    ]);
  });

  it("offers both alias and literal targets without delivering to the open editor", async () => {
    const turn = _makeTurn('Add a heading to "[dashboard 1]"');
    const queuePendingEdit = vi.fn();
    turn.pageContext = {
      app: "dashboard",
      dashboard: { id: "alias-A", name: "Cases_Alice", tiles: [] },
    };
    turn.dashboardEditor = createPartialDoubleForTest<
      DataAgentTurnOptions["dashboardEditor"]
    >({
      activeDashboardId: "alias-A",
      route: { dashboardId: "alias-A", epoch: 1 },
      dispatch: { queuePendingEdit },
      getState: () => {
        return { editorData: { root: { props: {} }, content: [] } };
      },
    });
    vi.mocked(loadWorkspaceDashboardCandidates).mockResolvedValueOnce([
      { id: "alias-A", name: "Cases_Alice" },
      { id: "literal-B", name: "[dashboard 1]" },
    ]);
    const conversation = _makeConversation(turn);
    buildAgentTurnInputs({
      conversation,
      turn,
      datasets: [],
      pageContext: turn.pageContext,
      privacy: "hosted",
    });
    const cards: DataAgentConversation["dashboardCards"] = [];
    expect(
      await addAgentDashboardBlock({
        turn,
        cards,
        request: {
          dashboard: "[dashboard 1]",
          block: { kind: "HeadingBlock", text: "Notes" },
        },
      }),
    ).toEqual({ kind: "card_shown" });
    expect(cards[0]?.candidates).toEqual([
      { id: "alias-A", name: "Cases_Alice" },
      { id: "literal-B", name: "[dashboard 1]" },
    ]);
    expect(queuePendingEdit).not.toHaveBeenCalled();
  });
});
