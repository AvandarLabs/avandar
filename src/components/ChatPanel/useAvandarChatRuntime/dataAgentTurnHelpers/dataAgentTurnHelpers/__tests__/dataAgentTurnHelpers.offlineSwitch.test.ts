// @vitest-environment happy-dom
/** Tests offline conversation reconciliation across online/offline switches. */
import { describe, expect, it, vi } from "vitest";
import { ChatViewEvent } from "@/components/ChatPanel/ChatViewEvent/ChatViewEvent";
import { askConversationDataAgent } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/dataAgentTurnHelpers";
import {
  keepText,
  makeConversationTurn,
  noName,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/__tests__/dataAgentTurnHelpers.fixtures";
import {
  createHost,
  createLlm,
  US,
} from "@/lib/agent/dataAgent/offline/__tests__/offlineDataAgent.fixtures";
import { createOfflineDataAgent } from "@/lib/agent/dataAgent/offline/createOfflineDataAgent/createOfflineDataAgent";
import { createSqlPlaceholderVault } from "@/lib/agent/dataAgent/pagePrivacy/SqlPlaceholderVault";
import type {
  AgentConversationState,
  DataAgentConversation,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
import type { LocalLlm, LocalLlmRequest } from "@/lib/agent/localModels/LocalLlm";

vi.mock("@/lib/dataDictionaries/loadColumnCodes/loadColumnCodes", () => {
  return { loadColumnCodes: vi.fn().mockResolvedValue(new Map()) };
});

vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return { AnalyticsClient: { logEvent: vi.fn() } };
});

vi.mock(
  "@/lib/agent/dataAgent/offline/profileOfflineDatasets/profileOfflineDatasets",
  () => {
    return { profileOfflineDatasets: vi.fn().mockResolvedValue([]) };
  },
);

vi.mock(
  "@/lib/agent/dataAgent/offline/findQuestionValues/findQuestionValues",
  () => {
    return { findQuestionValues: vi.fn().mockResolvedValue([]) };
  },
);

const DASHBOARD_PAGE =
  "<current_page>\nDashboard: Budget\n</current_page>";

function _hasActionKind(options: {
  request: LocalLlmRequest | undefined;
  action: "reply" | "run_query" | "add_dashboard_block";
}): boolean {
  return JSON.stringify(options.request?.jsonSchema ?? {}).includes(
    `"${options.action}"`,
  );
}

function _buildOfflineConversation(options: {
  turnRef: AgentConversationState["turnRef"];
  llm: LocalLlm;
  addDashboardBlock: ReturnType<typeof vi.fn>;
}): DataAgentConversation {
  return {
    turnRef: options.turnRef,
    results: [],
    resultsByTurn: [],
    sqlVault: createSqlPlaceholderVault(),
    dashboardCards: [],
    datasets: [US],
    dataAgent: createOfflineDataAgent({
      datasets: [US],
      host: createHost({
        checkQuery: vi.fn().mockResolvedValue({
          kind: "rows",
          columns: [
            { name: "state", type: "VARCHAR" },
            { name: "cases", type: "INTEGER" },
          ],
          rowCount: 3,
        }),
        addDashboardBlock: options.addDashboardBlock,
      }),
      llm: options.llm,
      models: { answer: "answer-model", router: "router-model" },
      contextWindow: 8192,
      today: "2026-12-22",
      workspaceSlug: "acme",
    }),
  };
}

function _createOfflineHarness(llm: LocalLlm) {
  const conversations = new Map<string, DataAgentConversation>();
  const addDashboardBlock = vi.fn().mockResolvedValue({
    kind: "card_shown" as const,
    dashboardName: "Budget",
  });
  const createConversation = vi.fn(
    async (
      turnRef: AgentConversationState["turnRef"],
    ): Promise<DataAgentConversation> => {
      return _buildOfflineConversation({ turnRef, llm, addDashboardBlock });
    },
  );

  const askOffline = (thread: readonly string[], chatGeneration = 0) => {
    return askConversationDataAgent({
      conversations,
      turn: {
        ...makeConversationTurn(thread, chatGeneration),
        isOffline: true,
      },
      buildTurnInputs: () => {
        return {
          blocks: { pageBlock: DASHBOARD_PAGE },
          nameOf: noName,
          maskAssistantText: keepText,
        };
      },
      createConversation,
    });
  };

  return { askOffline, createConversation, addDashboardBlock };
}

describe("askConversationDataAgent offline conversation reconciliation across online switches", () => {
  it("reconciles offline map -> online bar chart -> offline dashboard destination so add_dashboard_block is offered", async () => {
    const { llm, requests } = createLlm([
      JSON.stringify({
        action: "reply",
        text: "Reconnect to discover or add saved maps.",
      }),
      JSON.stringify({
        action: "add_dashboard_block",
        args: {
          dashboard: "Budget",
          block: {
            kind: "DataViz",
            prompt: "Cases by state",
            vizType: "bar",
            sql: 'SELECT "state", "cases" FROM "t0"',
          },
          summary: "Added bar chart.",
        },
      }),
      JSON.stringify({
        action: "run_query",
        args: {
          sql: 'SELECT COUNT(*) AS total FROM "t0"',
          summary: "Counted.",
        },
      }),
      JSON.stringify({ action: "reply", text: "There are 42 cases." }),
    ]);
    const { askOffline, createConversation, addDashboardBlock } =
      _createOfflineHarness(llm);

    // Turn 1 (offline): map request caches offline map intent.
    await askOffline(["Show me a map of cases"]);

    // Turn 2 ran online (bar chart). Turn 3 returns offline on same thread.
    const switchStart = requests.length;
    await askOffline([
      "Show me a map of cases",
      "Reconnect to discover or add saved maps.",
      "Show a bar chart of cases by state",
      "Here is the bar chart of cases by state.",
      "Add it to the Budget dashboard",
    ]);

    const firstAfterSwitch = requests
      .slice(switchStart)
      .find((req) => {
        return req.modelId === "answer-model";
      });
    expect(createConversation).toHaveBeenCalledTimes(2);
    expect(
      _hasActionKind({
        request: firstAfterSwitch,
        action: "add_dashboard_block",
      }),
    ).toBe(true);
    expect(
      _hasActionKind({ request: firstAfterSwitch, action: "reply" }),
    ).toBe(false);
    expect(addDashboardBlock).toHaveBeenCalledTimes(1);
    const userPrompt = firstAfterSwitch?.messages.findLast((m) => {
      return m.role === "user";
    })?.content;
    expect(userPrompt).toContain("Show a bar chart of cases by state");

    // Turn 4 (contiguous offline): reuses rebuilt session, no sticky state.
    const freshStart = requests.length;
    await askOffline([
      "Show me a map of cases",
      "Reconnect to discover or add saved maps.",
      "Show a bar chart of cases by state",
      "Here is the bar chart of cases by state.",
      "Add it to the Budget dashboard",
      "Ready to add the chart.",
      "How many cases in Ohio?",
    ]);
    const firstFresh = requests
      .slice(freshStart)
      .find((req) => {
        return req.modelId === "answer-model";
      });
    expect(createConversation).toHaveBeenCalledTimes(2);
    expect(
      _hasActionKind({ request: firstFresh, action: "run_query" }),
    ).toBe(true);
    expect(_hasActionKind({ request: firstFresh, action: "reply" })).toBe(
      false,
    );
  });

  it("reconciles offline data -> online map -> offline dashboard destination so reconnect guidance is given without add_dashboard_block", async () => {
    const { llm, requests } = createLlm([
      JSON.stringify({
        action: "run_query",
        args: {
          sql: 'SELECT COUNT(*) AS total FROM "t0"',
          summary: "Counted.",
        },
      }),
      JSON.stringify({ action: "reply", text: "There are 42 cases." }),
      JSON.stringify({
        action: "reply",
        text: "Reconnect to discover or add saved maps.",
      }),
      JSON.stringify({
        action: "run_query",
        args: {
          sql: 'SELECT COUNT(*) AS total FROM "t0"',
          summary: "Counted yesterday.",
        },
      }),
      JSON.stringify({ action: "reply", text: "Hubo 42 solicitudes." }),
    ]);
    const { askOffline, createConversation, addDashboardBlock } =
      _createOfflineHarness(llm);

    // Turn 1 (offline): ordinary data query caches non-map offline state.
    await askOffline(["How many cases?"]);

    // Turn 2 ran online (Spanish map). Turn 3 returns offline on same thread.
    const switchStart = requests.length;
    await askOffline([
      "How many cases?",
      "There are 42 cases.",
      "¿Y un mapa de dónde vienen las solicitudes?",
      "Encontré el mapa Origins.",
      "Add it to the Budget dashboard",
    ]);

    const firstAfterSwitch = requests
      .slice(switchStart)
      .find((req) => {
        return req.modelId === "answer-model";
      });
    expect(createConversation).toHaveBeenCalledTimes(2);
    expect(
      _hasActionKind({ request: firstAfterSwitch, action: "reply" }),
    ).toBe(true);
    expect(
      _hasActionKind({
        request: firstAfterSwitch,
        action: "add_dashboard_block",
      }),
    ).toBe(false);
    expect(addDashboardBlock).not.toHaveBeenCalled();

    // Turn 4 (contiguous offline): clears map mode and reuses conversation.
    const freshStart = requests.length;
    await askOffline([
      "How many cases?",
      "There are 42 cases.",
      "¿Y un mapa de dónde vienen las solicitudes?",
      "Encontré el mapa Origins.",
      "Add it to the Budget dashboard",
      "Reconnect to discover or add saved maps.",
      "¿Cuántas solicitudes hubo ayer?",
    ]);
    const firstFresh = requests
      .slice(freshStart)
      .find((req) => {
        return req.modelId === "answer-model";
      });
    expect(createConversation).toHaveBeenCalledTimes(2);
    expect(
      _hasActionKind({ request: firstFresh, action: "run_query" }),
    ).toBe(true);
    expect(_hasActionKind({ request: firstFresh, action: "reply" })).toBe(
      false,
    );
  });

  it("keeps one offline conversation for contiguous chained map follow-ups and ignores view-change lines for previousUserText", async () => {
    const { llm, requests } = createLlm([
      JSON.stringify({ action: "reply", text: "Reconnect for maps." }),
      JSON.stringify({ action: "reply", text: "Reconnect to pick a map." }),
      JSON.stringify({ action: "reply", text: "Reconnect to add it." }),
      JSON.stringify({ action: "reply", text: "Reconnect after view change." }),
    ]);
    const { askOffline, createConversation, addDashboardBlock } =
      _createOfflineHarness(llm);

    await askOffline(["Show me a map of cases"]);
    await askOffline(["Show me a map of cases", "Reconnect for maps.", "Sí"]);
    const chainedStart = requests.length;
    await askOffline([
      "Show me a map of cases",
      "Reconnect for maps.",
      "Sí",
      "Reconnect to pick a map.",
      "Add it to the Budget dashboard",
    ]);

    expect(createConversation).toHaveBeenCalledTimes(1);
    const chainedAnswer = requests
      .slice(chainedStart)
      .find((req) => {
        return req.modelId === "answer-model";
      });
    expect(_hasActionKind({ request: chainedAnswer, action: "reply" })).toBe(
      true,
    );
    expect(
      _hasActionKind({
        request: chainedAnswer,
        action: "add_dashboard_block",
      }),
    ).toBe(false);

    // View-change event before a follow-up still inherits the map turn.
    const viewLine = ChatViewEvent.format({
      app: "dashboards",
      route: "/acme/dashboards",
    });
    const viewStart = requests.length;
    await askConversationDataAgent({
      conversations: new Map(),
      turn: {
        ...makeConversationTurn([], 9),
        isOffline: true,
        apiMessages: [
          {
            __type: "ChatClientMessage",
            role: "user",
            content: "Show me a map of cases",
          },
          {
            __type: "ChatClientMessage",
            role: "assistant",
            content: "Reconnect for maps.",
          },
          {
            __type: "ChatClientMessage",
            role: "user",
            content: viewLine,
          },
          {
            __type: "ChatClientMessage",
            role: "user",
            content: "Add it to the Budget dashboard",
          },
        ],
      },
      buildTurnInputs: () => {
        return {
          blocks: { pageBlock: DASHBOARD_PAGE },
          nameOf: noName,
          maskAssistantText: keepText,
        };
      },
      createConversation,
    });
    const viewAnswer = requests
      .slice(viewStart)
      .find((req) => {
        return req.modelId === "answer-model";
      });
    expect(_hasActionKind({ request: viewAnswer, action: "reply" })).toBe(true);
    expect(
      _hasActionKind({ request: viewAnswer, action: "add_dashboard_block" }),
    ).toBe(false);
    expect(addDashboardBlock).not.toHaveBeenCalled();
  });
});
