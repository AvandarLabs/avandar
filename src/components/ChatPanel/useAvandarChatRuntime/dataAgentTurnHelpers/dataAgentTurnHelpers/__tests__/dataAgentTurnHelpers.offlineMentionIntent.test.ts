// @vitest-environment happy-dom
/** Tests mention-neutralized offline intent and punctuation-bearing chips. */
import { propEq } from "@avandar/utils";
import { describe, expect, it, vi } from "vitest";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import {
  keepText,
  makeConversationTurn,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/__tests__/dataAgentTurnHelpers.fixtures";
import { askConversationDataAgent } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/dataAgentTurnHelpers";
import {
  createHost,
  createLlm,
} from "@/lib/agent/dataAgent/offline/__tests__/offlineDataAgent.fixtures";
import { createOfflineDataAgent } from "@/lib/agent/dataAgent/offline/createOfflineDataAgent/createOfflineDataAgent";
import { findQuestionValues } from "@/lib/agent/dataAgent/offline/findQuestionValues/findQuestionValues";
import { createSqlPlaceholderVault } from "@/lib/agent/dataAgent/pagePrivacy/SqlPlaceholderVault";
import type { DataAgentDataset } from "$/agent/dataAgent/buildDataAgentSystemPrompt";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type {
  AgentConversationState,
  DataAgentConversation,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
import type {
  LocalLlm,
  LocalLlmRequest,
} from "@/lib/agent/localModels/LocalLlm";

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

const COUNTY_MAP: DataAgentDataset = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "County Map.csv",
  columns: [
    { name: "county", dataType: "varchar" },
    { name: "total", dataType: "bigint" },
  ],
};

const DONDE_VIVEN: DataAgentDataset = {
  id: "22222222-2222-4222-8222-222222222222",
  name: "¿Dónde viven?",
  columns: [{ name: "municipio", dataType: "varchar" }],
};

const ORIGINS_MAP_ID = "33333333-3333-4333-8333-333333333333";
const COLLIDING_DASH_ID = "44444444-4444-4444-8444-444444444444";
const UNKNOWN_DATASET_ID = "99999999-9999-4999-8999-999999999999";
const DASHBOARD_PAGE = "<current_page>\nDashboard: Budget\n</current_page>";

function _token(ref: Gadget.Ref): string {
  return ChatMentionToken.buildToken(ref);
}

function _hasActionKind(options: {
  request: LocalLlmRequest | undefined;
  action: "reply" | "run_query" | "add_dashboard_block";
}): boolean {
  return JSON.stringify(options.request?.jsonSchema ?? {}).includes(
    `"${options.action}"`,
  );
}

function _nameOf(ref: Gadget.Ref): string {
  if (ref.gadgetType === "dataset" && ref.gadgetId === COUNTY_MAP.id) {
    return COUNTY_MAP.name;
  }
  if (ref.gadgetType === "dataset" && ref.gadgetId === DONDE_VIVEN.id) {
    return DONDE_VIVEN.name;
  }
  if (ref.gadgetType === "map" && ref.gadgetId === ORIGINS_MAP_ID) {
    return "Origins";
  }
  if (ref.gadgetType === "dashboard" && ref.gadgetId === COLLIDING_DASH_ID) {
    return DONDE_VIVEN.name;
  }
  return "an unavailable dataset";
}

function _makeOfflineConv(options: {
  turnRef: AgentConversationState["turnRef"];
  llm: LocalLlm;
  addDashboardBlock: ReturnType<typeof vi.fn>;
}): DataAgentConversation {
  const datasets = [COUNTY_MAP, DONDE_VIVEN];
  return {
    turnRef: options.turnRef,
    results: [],
    resultsByTurn: [],
    sqlVault: createSqlPlaceholderVault(),
    dashboardCards: [],
    datasets,
    dataAgent: createOfflineDataAgent({
      datasets,
      host: createHost({
        checkQuery: vi.fn().mockResolvedValue({
          kind: "rows",
          columns: [
            { name: "county", type: "VARCHAR" },
            { name: "total", type: "INTEGER" },
          ],
          rowCount: 2,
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

function _createDataRouterLlm(answerReplies: readonly string[]) {
  const requests: LocalLlmRequest[] = [];
  let index = 0;
  const llm: LocalLlm = {
    complete: async (request) => {
      requests.push(request);
      if (request.modelId === "router-model") {
        return {
          text: '{"route":"data"}',
          promptTokens: 1,
          completionTokens: 1,
        };
      }
      const text = answerReplies[index] ?? answerReplies.at(-1)!;
      index += 1;
      return { text, promptTokens: 1, completionTokens: 1 };
    },
  };
  return { llm, requests };
}

function _buildHarness(llm: LocalLlm) {
  const conversations = new Map<string, DataAgentConversation>();
  const addDashboardBlock = vi.fn().mockResolvedValue({
    kind: "card_shown" as const,
    dashboardName: "Budget",
  });
  const createConversation = vi.fn(
    async (turnRef: AgentConversationState["turnRef"]) => {
      return _makeOfflineConv({ turnRef, llm, addDashboardBlock });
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
          nameOf: _nameOf,
          maskAssistantText: keepText,
        };
      },
      createConversation,
    });
  };
  return { askOffline, addDashboardBlock };
}

const COUNTY_CHIP = _token({
  gadgetType: "dataset",
  gadgetId: COUNTY_MAP.id,
  subId: null,
});
const DONDE_CHIP = _token({
  gadgetType: "dataset",
  gadgetId: DONDE_VIVEN.id,
  subId: null,
});
const ORIGINS_MAP_CHIP = _token({
  gadgetType: "map",
  gadgetId: ORIGINS_MAP_ID,
  subId: null,
});

describe("mention-neutralized direct intent (P6-R1.1)", () => {
  it("does not enter map mode for restored chart + assent using a dataset named County Map.csv", async () => {
    const { llm, requests } = createLlm([
      '{"action":"add_dashboard_block","args":{"dashboard":"Budget","block":{"kind":"DataViz","prompt":"Bar chart by county","vizType":"bar","sql":"SELECT \\"county\\", \\"total\\" FROM \\"t0\\""},"summary":"Added bar chart."}}',
    ]);
    const { askOffline, addDashboardBlock } = _buildHarness(llm);

    await askOffline([
      `Make a bar chart from ${COUNTY_CHIP}`,
      "Group by county?",
      "Sí",
      "Here is the chart.",
      "Add it to the Budget dashboard",
    ]);

    const first = requests.find(propEq("modelId", "answer-model"));
    expect(
      _hasActionKind({ request: first, action: "add_dashboard_block" }),
    ).toBe(true);
    expect(_hasActionKind({ request: first, action: "reply" })).toBe(false);
    expect(addDashboardBlock).toHaveBeenCalledTimes(1);
  });

  it("keeps live chart + assent + destination out of map mode and preserves unaltered named text", async () => {
    vi.mocked(findQuestionValues).mockClear();
    const { llm, requests } = _createDataRouterLlm([
      '{"action":"run_query","args":{"sql":"SELECT \\"county\\", \\"total\\" FROM \\"t0\\"","summary":"Charted."}}',
      '{"action":"reply","text":"Group by county?"}',
      '{"action":"run_query","args":{"sql":"SELECT \\"county\\", \\"total\\" FROM \\"t0\\"","summary":"Grouped."}}',
      '{"action":"reply","text":"Here is the chart."}',
      '{"action":"add_dashboard_block","args":{"dashboard":"Budget","block":{"kind":"DataViz","prompt":"Bar chart by county","vizType":"bar","sql":"SELECT \\"county\\", \\"total\\" FROM \\"t0\\""},"summary":"Added bar chart."}}',
    ]);
    const { askOffline, addDashboardBlock } = _buildHarness(llm);

    await askOffline([`Make a bar chart from ${COUNTY_CHIP}`]);
    const firstTurnRequest = requests.find(propEq("modelId", "answer-model"));
    expect(
      _hasActionKind({ request: firstTurnRequest, action: "run_query" }),
    ).toBe(true);
    expect(_hasActionKind({ request: firstTurnRequest, action: "reply" })).toBe(
      false,
    );
    expect(findQuestionValues).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        question: 'Make a bar chart from @"County Map.csv"',
      }),
    );
    expect(
      firstTurnRequest?.messages.findLast((message) => {
        return message.role === "user";
      })?.content,
    ).toContain('@"County Map.csv"');

    await askOffline([
      `Make a bar chart from ${COUNTY_CHIP}`,
      "Group by county?",
      "Sí",
    ]);
    const thirdStart = requests.length;
    await askOffline([
      `Make a bar chart from ${COUNTY_CHIP}`,
      "Group by county?",
      "Sí",
      "Here is the chart.",
      "Add it to the Budget dashboard",
    ]);
    const thirdTurnRequest = requests
      .slice(thirdStart)
      .find(propEq("modelId", "answer-model"));
    expect(
      _hasActionKind({
        request: thirdTurnRequest,
        action: "add_dashboard_block",
      }),
    ).toBe(true);
    expect(_hasActionKind({ request: thirdTurnRequest, action: "reply" })).toBe(
      false,
    );
    expect(addDashboardBlock).toHaveBeenCalledTimes(1);
  });

  it("preserves explicit map requests with dataset chips and actual map gadget refs", async () => {
    const mapPrompts = [
      `Show me a map of ${COUNTY_CHIP}`,
      `Add ${ORIGINS_MAP_CHIP} to the Budget dashboard`,
    ];
    for (const prompt of mapPrompts) {
      vi.mocked(findQuestionValues).mockClear();
      const { llm, requests } = createLlm([
        '{"action":"reply","text":"Reconnect to discover or add saved maps."}',
      ]);
      const { askOffline, addDashboardBlock } = _buildHarness(llm);

      await askOffline([prompt]);
      const first = requests.find(propEq("modelId", "answer-model"));
      expect(_hasActionKind({ request: first, action: "reply" })).toBe(true);
      expect(
        _hasActionKind({ request: first, action: "add_dashboard_block" }),
      ).toBe(false);
      expect(findQuestionValues).not.toHaveBeenCalled();
      expect(addDashboardBlock).not.toHaveBeenCalled();
    }
  });
});

describe("question-mark dataset chip selection vs real questions (P6-R1.2)", () => {
  it("recognizes sole resolved chip named '¿Dónde viven?' in live and restored chains", async () => {
    // Live chain: map -> sole chip with '?'.
    vi.mocked(findQuestionValues).mockClear();
    const { llm: liveLlm, requests: liveRequests } = createLlm([
      '{"action":"reply","text":"¿Qué conjunto de datos?"}',
      '{"action":"reply","text":"Conéctate para añadir mapas."}',
    ]);
    const live = _buildHarness(liveLlm);
    await live.askOffline(["¿Y un mapa?"]);
    const chipStart = liveRequests.length;
    await live.askOffline([
      "¿Y un mapa?",
      "¿Qué conjunto de datos?",
      DONDE_CHIP,
    ]);
    const chipFirst = liveRequests
      .slice(chipStart)
      .find(propEq("modelId", "answer-model"));
    expect(_hasActionKind({ request: chipFirst, action: "reply" })).toBe(true);
    expect(
      _hasActionKind({ request: chipFirst, action: "add_dashboard_block" }),
    ).toBe(false);
    expect(findQuestionValues).not.toHaveBeenCalled();

    // Restored chain: map -> sole chip with '?' -> destination.
    vi.mocked(findQuestionValues).mockClear();
    const { llm: restLlm, requests: restRequests } = createLlm([
      '{"action":"reply","text":"Conéctate para añadir mapas."}',
    ]);
    const restored = _buildHarness(restLlm);
    await restored.askOffline([
      "¿Y un mapa?",
      "¿Qué conjunto de datos?",
      DONDE_CHIP,
      "Conéctate para añadir mapas.",
      "Añádelo al tablero",
    ]);
    const restFirst = restRequests.find(propEq("modelId", "answer-model"));
    expect(_hasActionKind({ request: restFirst, action: "reply" })).toBe(true);
    expect(
      _hasActionKind({ request: restFirst, action: "add_dashboard_block" }),
    ).toBe(false);
    expect(findQuestionValues).not.toHaveBeenCalled();
  });

  it("routes real questions, trailing '?', and unknown/colliding chips to data with value matching", async () => {
    const nonSelections = [
      `¿Cuántas filas hay en ${DONDE_CHIP}?`,
      `${DONDE_CHIP}?`,
      _token({
        gadgetType: "dataset",
        gadgetId: UNKNOWN_DATASET_ID,
        subId: null,
      }),
      _token({
        gadgetType: "dashboard",
        gadgetId: COLLIDING_DASH_ID,
        subId: null,
      }),
    ];

    for (const message of nonSelections) {
      vi.mocked(findQuestionValues).mockClear();
      const { llm, requests } = _createDataRouterLlm([
        '{"action":"run_query","args":{"sql":"SELECT COUNT(*) FROM \\"t0\\"","summary":"Counted."}}',
        '{"action":"reply","text":"Done."}',
      ]);
      const { askOffline } = _buildHarness(llm);
      await askOffline(["¿Y un mapa?", "¿Qué conjunto de datos?", message]);

      const first = requests.find(propEq("modelId", "answer-model"));
      expect(_hasActionKind({ request: first, action: "run_query" })).toBe(
        true,
      );
      expect(_hasActionKind({ request: first, action: "reply" })).toBe(false);
      expect(findQuestionValues).toHaveBeenCalledTimes(1);
    }
  });
});
