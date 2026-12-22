// @vitest-environment happy-dom
/** Tests offline map follow-ups targeting dashboard mention chips (P7-R1.1). */
import { describe, expect, it, vi } from "vitest";
import { getAgentGadgetName } from "$/agent/mentions/AgentGadgetContext";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { askConversationDataAgent } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/dataAgentTurnHelpers";
import {
  keepText,
  makeConversationTurn,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/__tests__/dataAgentTurnHelpers.fixtures";
import {
  createHost,
  createLlm,
} from "@/lib/agent/dataAgent/offline/__tests__/offlineDataAgent.fixtures";
import { createOfflineDataAgent } from "@/lib/agent/dataAgent/offline/createOfflineDataAgent/createOfflineDataAgent";
import { findQuestionValues } from "@/lib/agent/dataAgent/offline/findQuestionValues/findQuestionValues";
import { createSqlPlaceholderVault } from "@/lib/agent/dataAgent/pagePrivacy/SqlPlaceholderVault";
import type { DataAgentDataset } from "$/agent/dataAgent/buildDataAgentSystemPrompt";
import type { AgentGadgetContext } from "$/agent/mentions/AgentGadgetContext";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type {
  AgentConversationState,
  AgentTurnGadgetContext,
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

const REQUESTS_DATASET: DataAgentDataset = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Requests.csv",
  columns: [
    { name: "county", dataType: "varchar" },
    { name: "total", dataType: "bigint" },
  ],
};

const COUNTY_MAP_DASH_REF: Gadget.Ref = {
  gadgetType: "dashboard",
  gadgetId: "22222222-2222-4222-8222-222222222222",
  subId: null,
};
const UNKNOWN_DASH_REF: Gadget.Ref = {
  gadgetType: "dashboard",
  gadgetId: "99999999-9999-4999-8999-999999999999",
  subId: null,
};
const REQUESTS_DATASET_REF: Gadget.Ref = {
  gadgetType: "dataset",
  gadgetId: REQUESTS_DATASET.id,
  subId: null,
};
const CONCEPT_REF: Gadget.Ref = {
  gadgetType: "concept",
  gadgetId: "33333333-3333-4333-8333-333333333333",
  subId: null,
};

const COUNTY_MAP_DASH_CHIP = ChatMentionToken.buildToken(COUNTY_MAP_DASH_REF);
const UNKNOWN_DASH_CHIP = ChatMentionToken.buildToken(UNKNOWN_DASH_REF);
const REQUESTS_CHIP = ChatMentionToken.buildToken(REQUESTS_DATASET_REF);
const CONCEPT_CHIP = ChatMentionToken.buildToken(CONCEPT_REF);

const GADGET_CONTEXT: AgentTurnGadgetContext = {
  attachedRefs: [],
  contexts: new Map<string, AgentGadgetContext>([
    [
      ChatMentionToken.buildRefKey(COUNTY_MAP_DASH_REF),
      {
        kind: "dashboard",
        ref: COUNTY_MAP_DASH_REF,
        name: "County Map",
        tiles: [],
      },
    ],
    [
      ChatMentionToken.buildRefKey(UNKNOWN_DASH_REF),
      { kind: "unavailable", ref: UNKNOWN_DASH_REF },
    ],
    [
      ChatMentionToken.buildRefKey(REQUESTS_DATASET_REF),
      { kind: "dataset", ref: REQUESTS_DATASET_REF, name: REQUESTS_DATASET.name },
    ],
    [
      ChatMentionToken.buildRefKey(CONCEPT_REF),
      { kind: "concept", ref: CONCEPT_REF, name: "Cases", fieldNames: [] },
    ],
  ]),
};

function _hasActionKind(options: {
  request: LocalLlmRequest | undefined;
  action: "reply" | "run_query" | "add_dashboard_block";
}): boolean {
  return JSON.stringify(options.request?.jsonSchema ?? {}).includes(
    `"${options.action}"`,
  );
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

function _makeOfflineConv(options: {
  turnRef: AgentConversationState["turnRef"];
  llm: LocalLlm;
  addDashboardBlock: ReturnType<typeof vi.fn>;
}): DataAgentConversation {
  const datasets = [REQUESTS_DATASET];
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

function _buildHarness(llm: LocalLlm) {
  const conversations = new Map<string, DataAgentConversation>();
  const addDashboardBlock = vi.fn().mockResolvedValue({
    kind: "card_shown" as const,
    dashboardName: "County Map",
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
        gadgetContext: GADGET_CONTEXT,
      },
      buildTurnInputs: () => {
        return {
          blocks: {},
          nameOf: (ref) => {
            const ctx = GADGET_CONTEXT.contexts?.get(
              ChatMentionToken.buildRefKey(ref),
            ) ?? { kind: "unavailable" as const, ref };
            return getAgentGadgetName(ctx);
          },
          maskAssistantText: keepText,
        };
      },
      createConversation,
    });
  };
  return { askOffline, addDashboardBlock };
}

describe("offline map follow-ups targeting dashboard mention chips (P7-R1.1)", () => {
  it("permits reconnect guidance without add_dashboard_block for live and restored English dashboard-chip destinations", async () => {
    // Live turn sequence: map -> "Add it to [County Map dashboard chip]".
    vi.mocked(findQuestionValues).mockClear();
    const { llm: liveLlm, requests: liveReqs } = createLlm([
      '{"action":"reply","text":"Reconnect to discover or add saved maps."}',
      '{"action":"reply","text":"Reconnect to add saved maps to County Map."}',
    ]);
    const live = _buildHarness(liveLlm);
    await live.askOffline(["Show me a map of requests"]);
    const secondStart = liveReqs.length;
    await live.askOffline([
      "Show me a map of requests",
      "Reconnect to discover or add saved maps.",
      `Add it to ${COUNTY_MAP_DASH_CHIP}`,
    ]);

    const liveFirst = liveReqs.slice(secondStart).find((r) => {
      return r.modelId === "answer-model";
    });
    expect(_hasActionKind({ request: liveFirst, action: "reply" })).toBe(true);
    expect(
      _hasActionKind({ request: liveFirst, action: "add_dashboard_block" }),
    ).toBe(false);
    expect(live.addDashboardBlock).not.toHaveBeenCalled();
    expect(findQuestionValues).not.toHaveBeenCalled();
    expect(
      liveFirst?.messages.findLast((m) => {
        return m.role === "user";
      })?.content,
    ).toContain('Add it to @"County Map"');

    // Restored thread: map -> "Add it to [County Map dashboard chip]".
    vi.mocked(findQuestionValues).mockClear();
    const { llm: restLlm, requests: restReqs } = createLlm([
      '{"action":"reply","text":"Reconnect to add saved maps to County Map."}',
    ]);
    const restored = _buildHarness(restLlm);
    await restored.askOffline([
      "Show me a map of requests",
      "Found the Origins map.",
      `Add it to ${COUNTY_MAP_DASH_CHIP}`,
    ]);
    const restFirst = restReqs.find((r) => {
      return r.modelId === "answer-model";
    });
    expect(_hasActionKind({ request: restFirst, action: "reply" })).toBe(true);
    expect(
      _hasActionKind({ request: restFirst, action: "add_dashboard_block" }),
    ).toBe(false);
    expect(restored.addDashboardBlock).not.toHaveBeenCalled();
    expect(findQuestionValues).not.toHaveBeenCalled();
  });

  it("permits reconnect guidance without add_dashboard_block for Spanish dashboard-chip destinations", async () => {
    const spanishFollowUps = [
      `Añádelo a ${COUNTY_MAP_DASH_CHIP}`,
      `Ponlo en ${COUNTY_MAP_DASH_CHIP}`,
      `Sí, añádelo al panel ${COUNTY_MAP_DASH_CHIP}`,
    ];
    for (const followUp of spanishFollowUps) {
      vi.mocked(findQuestionValues).mockClear();
      const { llm, requests } = createLlm([
        '{"action":"reply","text":"Conéctate para añadir mapas."}',
      ]);
      const { askOffline, addDashboardBlock } = _buildHarness(llm);
      await askOffline([
        "¿Y un mapa de dónde vienen las solicitudes?",
        "Encontré el mapa Origins.",
        followUp,
      ]);
      const first = requests.find((r) => {
        return r.modelId === "answer-model";
      });
      expect(_hasActionKind({ request: first, action: "reply" })).toBe(true);
      expect(
        _hasActionKind({ request: first, action: "add_dashboard_block" }),
      ).toBe(false);
      expect(addDashboardBlock).not.toHaveBeenCalled();
      expect(findQuestionValues).not.toHaveBeenCalled();
    }
  });

  it("retains add_dashboard_block for a chart followed by a dashboard chip destination", async () => {
    const { llm, requests } = createLlm([
      '{"action":"add_dashboard_block","args":{"dashboard":"County Map","block":{"kind":"DataViz","prompt":"Requests by county","vizType":"bar","sql":"SELECT \\"county\\", \\"total\\" FROM \\"t0\\""},"summary":"Added chart."}}',
    ]);
    const { askOffline, addDashboardBlock } = _buildHarness(llm);

    await askOffline([
      `Make a bar chart from ${REQUESTS_CHIP}`,
      "Here is the bar chart.",
      `Add it to ${COUNTY_MAP_DASH_CHIP}`,
    ]);

    const first = requests.find((r) => {
      return r.modelId === "answer-model";
    });
    expect(
      _hasActionKind({ request: first, action: "add_dashboard_block" }),
    ).toBe(true);
    expect(_hasActionKind({ request: first, action: "reply" })).toBe(false);
    expect(addDashboardBlock).toHaveBeenCalledTimes(1);
  });

  it("rejects unresolved dashboard chips, non-dashboard chips, and arbitrary trailing mentions as map follow-ups", async () => {
    const rejectedFollowUps = [
      `Add it to ${UNKNOWN_DASH_CHIP}`,
      `Añádelo a ${UNKNOWN_DASH_CHIP}`,
      `Add it to ${REQUESTS_CHIP}`,
      `Add it to ${CONCEPT_CHIP}`,
      `Add it ${REQUESTS_CHIP}`,
      `Sí ${CONCEPT_CHIP}`,
    ];
    for (const followUp of rejectedFollowUps) {
      vi.mocked(findQuestionValues).mockClear();
      const { llm, requests } = _createDataRouterLlm([
        '{"action":"run_query","args":{"sql":"SELECT COUNT(*) FROM \\"t0\\"","summary":"Counted."}}',
        '{"action":"reply","text":"Done."}',
      ]);
      const { askOffline } = _buildHarness(llm);
      await askOffline([
        "Show me a map of requests",
        "Reconnect to discover or add saved maps.",
        followUp,
      ]);

      const first = requests.find((r) => {
        return r.modelId === "answer-model";
      });
      expect(_hasActionKind({ request: first, action: "run_query" })).toBe(
        true,
      );
      expect(_hasActionKind({ request: first, action: "reply" })).toBe(false);
      expect(findQuestionValues).toHaveBeenCalledTimes(1);
    }
  });
});
