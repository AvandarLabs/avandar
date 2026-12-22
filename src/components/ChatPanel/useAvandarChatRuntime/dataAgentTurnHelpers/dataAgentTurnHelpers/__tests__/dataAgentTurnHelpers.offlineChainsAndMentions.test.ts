// @vitest-environment happy-dom
/** Tests dataset mention chip selections and chained offline map recovery. */
import { describe, expect, it, vi } from "vitest";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { ChatViewEvent } from "@/components/ChatPanel/ChatViewEvent/ChatViewEvent";
import { askConversationDataAgent } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/dataAgentTurnHelpers";
import {
  keepText,
  makeConversationTurn,
  makeTurnWithRoles,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/__tests__/dataAgentTurnHelpers.fixtures";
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

const SOLICITUDES: DataAgentDataset = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Solicitudes.csv",
  columns: [{ name: "prioridad", dataType: "varchar" }],
};

const ESCAPED_LA: DataAgentDataset = {
  id: "22222222-2222-4222-8222-222222222222",
  name: 'Los "Angeles" <2026>.csv',
  columns: [{ name: "prioridad", dataType: "varchar" }],
};

const UNKNOWN_DATASET_ID = "99999999-9999-4999-8999-999999999999";
const DASHBOARD_ID = "88888888-8888-4888-8888-888888888888";
const DASHBOARD_PAGE = "<current_page>\nDashboard: Budget\n</current_page>";

function _hasActionKind(options: {
  request: LocalLlmRequest | undefined;
  action: "reply" | "run_query" | "add_dashboard_block";
}): boolean {
  return JSON.stringify(options.request?.jsonSchema ?? {}).includes(
    `"${options.action}"`,
  );
}

function _nameOf(ref: Gadget.Ref): string {
  if (ref.gadgetType === "dataset" && ref.gadgetId === SOLICITUDES.id) {
    return SOLICITUDES.name;
  }
  if (ref.gadgetType === "dataset" && ref.gadgetId === ESCAPED_LA.id) {
    return ESCAPED_LA.name;
  }
  if (ref.gadgetType === "dashboard" && ref.gadgetId === DASHBOARD_ID) {
    return SOLICITUDES.name;
  }
  return "an unavailable dataset";
}

function _makeOfflineConv(options: {
  turnRef: AgentConversationState["turnRef"];
  datasets: readonly DataAgentDataset[];
  llm: LocalLlm;
  addDashboardBlock: ReturnType<typeof vi.fn>;
}): DataAgentConversation {
  return {
    turnRef: options.turnRef,
    results: [],
    resultsByTurn: [],
    sqlVault: createSqlPlaceholderVault(),
    dashboardCards: [],
    datasets: options.datasets,
    dataAgent: createOfflineDataAgent({
      datasets: options.datasets,
      host: createHost({
        checkQuery: vi.fn().mockResolvedValue({
          kind: "rows",
          columns: [{ name: "prioridad", type: "VARCHAR" }],
          rowCount: 1,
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

function _buildHarness(options: {
  llm: LocalLlm;
  datasets?: readonly DataAgentDataset[];
}) {
  const datasets = options.datasets ?? [SOLICITUDES, ESCAPED_LA];
  const conversations = new Map<string, DataAgentConversation>();
  const addDashboardBlock = vi.fn().mockResolvedValue({
    kind: "card_shown" as const,
    dashboardName: "Budget",
  });
  const createConversation = vi.fn(
    async (turnRef: AgentConversationState["turnRef"]) => {
      return _makeOfflineConv({
        turnRef,
        datasets,
        llm: options.llm,
        addDashboardBlock,
      });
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
  return { askOffline, conversations, createConversation, addDashboardBlock };
}

function _datasetToken(gadgetId: string): string {
  return ChatMentionToken.buildToken({
    gadgetType: "dataset",
    gadgetId,
    subId: null,
  });
}

describe("offline dataset mention chip selections (P5-R1.2)", () => {
  it("recognizes sole resolved dataset chips including quoteBlockText-escaped names", async () => {
    const tokens = [
      _datasetToken(SOLICITUDES.id),
      _datasetToken(ESCAPED_LA.id),
    ];

    for (const token of tokens) {
      vi.mocked(findQuestionValues).mockClear();
      const { llm, requests } = createLlm([
        '{"action":"reply","text":"Reconnect for maps."}',
      ]);
      const { askOffline, addDashboardBlock } = _buildHarness({ llm });
      await askOffline([
        "¿Y un mapa de dónde vienen las solicitudes?",
        "¿Qué conjunto de datos?",
        token,
      ]);
      const firstAnswer = requests.find((r) => {
        return r.modelId === "answer-model";
      });
      expect(_hasActionKind({ request: firstAnswer, action: "reply" })).toBe(
        true,
      );
      expect(
        _hasActionKind({ request: firstAnswer, action: "add_dashboard_block" }),
      ).toBe(false);
      expect(findQuestionValues).not.toHaveBeenCalled();
      expect(addDashboardBlock).not.toHaveBeenCalled();
    }
  });

  it("routes a filter containing an escaped dataset chip to data with value matching", async () => {
    vi.mocked(findQuestionValues).mockClear();
    const token = _datasetToken(ESCAPED_LA.id);
    const { llm, requests } = createLlm([
      '{"action":"run_query","args":{"sql":"SELECT * FROM \\"t0\\"","summary":"Filtered."}}',
      '{"action":"reply","text":"Filtrado."}',
    ]);
    await _buildHarness({ llm }).askOffline([
      "¿Y un mapa de dónde vienen las solicitudes?",
      "¿Qué conjunto de datos?",
      `Filtra ${token} por prioridad`,
    ]);

    const firstAnswer = requests.find((r) => {
      return r.modelId === "answer-model";
    });
    expect(_hasActionKind({ request: firstAnswer, action: "run_query" })).toBe(
      true,
    );
    expect(_hasActionKind({ request: firstAnswer, action: "reply" })).toBe(
      false,
    );
    expect(findQuestionValues).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        question: 'Filtra @"Los \\"Angeles\\" \\u003c2026>.csv" por prioridad',
      }),
    );
  });

  it("does not treat unknown dataset or colliding dashboard mention chips as dataset map selections", async () => {
    const nonDatasetTokens = [
      _datasetToken(UNKNOWN_DATASET_ID),
      ChatMentionToken.buildToken({
        gadgetType: "dashboard",
        gadgetId: DASHBOARD_ID,
        subId: null,
      }),
    ];

    for (const token of nonDatasetTokens) {
      vi.mocked(findQuestionValues).mockClear();
      const requests: LocalLlmRequest[] = [];
      const answerReplies = [
        JSON.stringify({
          action: "run_query",
          args: { sql: 'SELECT * FROM "t0"', summary: "Checked." },
        }),
        JSON.stringify({ action: "reply", text: "Done." }),
      ];
      let answerIndex = 0;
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
          const text = answerReplies[answerIndex] ?? answerReplies.at(-1)!;
          answerIndex += 1;
          return { text, promptTokens: 1, completionTokens: 1 };
        },
      };
      const { askOffline } = _buildHarness({ llm });

      await askOffline([
        "¿Y un mapa de dónde vienen las solicitudes?",
        "¿Qué conjunto de datos?",
        token,
      ]);

      const firstAnswer = requests.find((req) => {
        return req.modelId === "answer-model";
      });
      expect(
        _hasActionKind({ request: firstAnswer, action: "run_query" }),
      ).toBe(true);
      expect(_hasActionKind({ request: firstAnswer, action: "reply" })).toBe(
        false,
      );
      expect(findQuestionValues).toHaveBeenCalledTimes(1);
    }
  });
});

describe("chained offline map intent recovery across rebuilds and restores (P5-R1.3)", () => {
  it("recovers map mode across offline map -> online assent -> offline dashboard destination", async () => {
    const { llm, requests } = createLlm([
      JSON.stringify({ action: "reply", text: "Reconnect for maps." }),
      JSON.stringify({ action: "reply", text: "Reconnect to add saved maps." }),
    ]);
    const { askOffline, createConversation, addDashboardBlock } = _buildHarness(
      { llm },
    );

    await askOffline(["Show me a map of cases"]);
    const switchStart = requests.length;
    await askOffline([
      "Show me a map of cases",
      "Reconnect for maps.",
      "Sí",
      "Which dashboard?",
      "Add it to the Budget dashboard",
    ]);

    const firstAfterSwitch = requests.slice(switchStart).find((req) => {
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
  });

  it("recovers longer restored chains with dataset chip and view events, and stops on chart/filter/no-map", async () => {
    const chip = _datasetToken(ESCAPED_LA.id);
    const viewLine = ChatViewEvent.format({
      app: "dashboards",
      route: "/acme/dashboards",
    });

    // Restored chain: map -> chip -> view change -> assent -> destination.
    const { llm: chainLlm, requests: chainReqs } = createLlm([
      '{"action":"reply","text":"Conéctate para añadir mapas."}',
    ]);
    const { createConversation } = _buildHarness({ llm: chainLlm });
    await askConversationDataAgent({
      conversations: new Map(),
      turn: {
        ...makeTurnWithRoles([
          ["user", "¿Y un mapa de dónde vienen las solicitudes?"],
          ["assistant", "¿Cuál?"],
          ["user", chip],
          ["assistant", "Mapa Origins."],
          ["user", viewLine],
          ["user", "Sí, el primero"],
          ["assistant", "¿A qué panel?"],
          ["user", "Añádelo al tablero"],
        ]),
        chatGeneration: 3,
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
    const chainFirst = chainReqs.find((r) => {
      return r.modelId === "answer-model";
    });
    expect(_hasActionKind({ request: chainFirst, action: "reply" })).toBe(true);
    expect(
      _hasActionKind({ request: chainFirst, action: "add_dashboard_block" }),
    ).toBe(false);

    // Interrupted chains (chart/filter) and no prior map offer dashboard tool.
    const nonMapThreads = [
      [
        "Show me a map of cases", "Reconnect.", "Sí", "Ok.",
        "Show a bar chart of cases", "Chart.",
        "Add it to the Budget dashboard",
      ],
      [
        "Show me a map of cases", "Reconnect.", "Sí", "Ok.",
        `Filtra ${chip} por prioridad`, "Filtrado.",
        "Add it to the Budget dashboard",
      ],
      ["How many cases?", "42.", "Sí", "Ok.", "Add it to the Budget dashboard"],
    ];
    for (const thread of nonMapThreads) {
      const { llm, requests } = createLlm([
        '{"action":"add_dashboard_block","args":{"dashboard":"Budget","block":{"kind":"HeadingBlock","text":"Summary"},"summary":"Added."}}',
      ]);
      await _buildHarness({ llm }).askOffline(thread, 5);
      const first = requests.find((r) => {
        return r.modelId === "answer-model";
      });
      expect(
        _hasActionKind({ request: first, action: "add_dashboard_block" }),
      ).toBe(true);
      expect(_hasActionKind({ request: first, action: "reply" })).toBe(false);
    }
  });
});
