/** Tests bounded dataset-selection follow-ups vs filter queries after maps. */
import { prop, propEq } from "@avandar/utils";
import { describe, expect, it, vi } from "vitest";
import { buildAgentTurnText } from "$/agent/pageContext/buildAgentTurnText";
import {
  createHost,
  createLlm,
} from "@/lib/agent/dataAgent/offline/__tests__/offlineDataAgent.fixtures";
import { isOfflineMapFollowUp } from "@/lib/agent/dataAgent/offline/classifyOfflineMessageHelpers/classifyOfflineMessageHelpers";
import { createOfflineDataAgent } from "@/lib/agent/dataAgent/offline/createOfflineDataAgent/createOfflineDataAgent";
import { findQuestionValues } from "@/lib/agent/dataAgent/offline/findQuestionValues/findQuestionValues";
import type { DataAgentDataset } from "$/agent/dataAgent/buildDataAgentSystemPrompt";
import type { LocalLlmRequest } from "@/lib/agent/localModels/LocalLlm";

vi.mock(
  "@/lib/agent/dataAgent/offline/profileOfflineDatasets/profileOfflineDatasets",
  () => {
    return {
      profileOfflineDatasets: vi.fn().mockResolvedValue([]),
    };
  },
);
vi.mock(
  "@/lib/agent/dataAgent/offline/findQuestionValues/findQuestionValues",
  () => {
    return {
      findQuestionValues: vi.fn().mockResolvedValue([]),
    };
  },
);

const SOLICITUDES: DataAgentDataset = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Solicitudes.csv",
  columns: [
    { name: "prioridad", dataType: "varchar" },
    { name: "estado", dataType: "varchar" },
  ],
};

const REQUESTS: DataAgentDataset = {
  id: "22222222-2222-4222-8222-222222222222",
  name: "Requests.csv",
  columns: [
    { name: "priority", dataType: "varchar" },
    { name: "status", dataType: "varchar" },
  ],
};

const LOS_ANGELES: DataAgentDataset = {
  id: "33333333-3333-4333-8333-333333333333",
  name: "Los Angeles.csv",
  columns: [{ name: "prioridad", dataType: "varchar" }],
};

const PROJECT_ONE: DataAgentDataset = {
  id: "44444444-4444-4444-8444-444444444444",
  name: "Project One.csv",
  columns: [{ name: "status", dataType: "varchar" }],
};

const SALES_DATASET: DataAgentDataset = {
  id: "55555555-5555-4555-8555-555555555555",
  name: "Sales Dataset.csv",
  columns: [{ name: "total", dataType: "bigint" }],
};

const DASHBOARD_PAGE = "<current_page>\nDashboard: Operations\n</current_page>";

function _hasActionKind(options: {
  request: LocalLlmRequest | undefined;
  action: "reply" | "run_query" | "add_dashboard_block";
}): boolean {
  return JSON.stringify(options.request?.jsonSchema ?? {}).includes(
    `"${options.action}"`,
  );
}

describe("offline map dataset-selection follow-ups vs filter queries", () => {
  it.each([
    "Filtra Solicitudes por prioridad",
    "Filter Requests by priority",
    "Filter Requests",
    "Open requests",
    "Solicitudes por prioridad",
    "Requests by status",
    "Con Solicitudes por prioridad",
    "Use Requests by status",
  ])(
    "rejects filter/data phrase %j as a bare dataset map follow-up",
    (message) => {
      expect(
        isOfflineMapFollowUp({
          message,
          datasetNames: [SOLICITUDES.name, REQUESTS.name],
        }),
      ).toBe(false);
    },
  );

  it.each([
    "Solicitudes",
    "Solicitudes.csv",
    "Sí, Solicitudes",
    "Usa Solicitudes",
    "Con Solicitudes, por favor.",
    "el dataset Solicitudes",
    "Requests",
    "Requests.csv",
    "the Requests dataset",
    "Use the Requests dataset",
    "Yes, Requests, please",
  ])("accepts bounded bare dataset choice %j as a map follow-up", (message) => {
    expect(
      isOfflineMapFollowUp({
        message,
        datasetNames: [SOLICITUDES.name, REQUESTS.name],
      }),
    ).toBe(true);
  });

  it("routes restored 'Filtra Solicitudes por prioridad' after a Spanish map turn to data with value matching", async () => {
    vi.mocked(findQuestionValues).mockClear();
    const { llm, requests } = createLlm([
      JSON.stringify({
        action: "run_query",
        args: {
          sql: 'SELECT * FROM "t0" WHERE "prioridad" = \'alta\'',
          summary: "Filtered Solicitudes by priority.",
        },
      }),
      JSON.stringify({ action: "reply", text: "Filtrado por prioridad." }),
    ]);
    const agent = createOfflineDataAgent({
      datasets: [SOLICITUDES],
      host: createHost(),
      llm,
      models: { answer: "answer-model", router: "router-model" },
      contextWindow: 8192,
      today: "2026-12-22",
    });

    const recapPrompt =
      "Earlier in this conversation:\nUser: ¿Y un mapa de dónde vienen las solicitudes?\nAssistant: Tengo el mapa Origins.\n\nFiltra Solicitudes por prioridad";
    await agent.ask({
      message: buildAgentTurnText({
        message: recapPrompt,
        pageBlock: DASHBOARD_PAGE,
      }),
      askOptions: {
        latestUserText: "Filtra Solicitudes por prioridad",
        previousUserText: "¿Y un mapa de dónde vienen las solicitudes?",
      },
    });

    const firstAnswer = requests.find(propEq("modelId", "answer-model"));
    expect(_hasActionKind({ request: firstAnswer, action: "run_query" })).toBe(
      true,
    );
    expect(_hasActionKind({ request: firstAnswer, action: "reply" })).toBe(
      false,
    );
    expect(findQuestionValues).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        question: "Filtra Solicitudes por prioridad",
      }),
    );
  });

  it("routes fresh English control 'Filter Requests by priority' after a map turn to data with value matching", async () => {
    vi.mocked(findQuestionValues).mockClear();
    const { llm, requests } = createLlm([
      JSON.stringify({
        action: "run_query",
        args: {
          sql: 'SELECT * FROM "t0" WHERE "priority" = \'high\'',
          summary: "Filtered Requests by priority.",
        },
      }),
      JSON.stringify({ action: "reply", text: "Filtered by priority." }),
    ]);
    const agent = createOfflineDataAgent({
      datasets: [REQUESTS],
      host: createHost(),
      llm,
      models: { answer: "answer-model", router: "router-model" },
      contextWindow: 8192,
      today: "2026-12-22",
    });

    await agent.ask({
      message: "Filter Requests by priority",
      askOptions: {
        latestUserText: "Filter Requests by priority",
        previousUserText: "Show me a map of requests",
      },
    });

    const firstAnswer = requests.find(propEq("modelId", "answer-model"));
    expect(_hasActionKind({ request: firstAnswer, action: "run_query" })).toBe(
      true,
    );
    expect(_hasActionKind({ request: firstAnswer, action: "reply" })).toBe(
      false,
    );
    expect(findQuestionValues).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        question: "Filter Requests by priority",
      }),
    );
  });

  it("exits map mode on continuous offline 'Filtra Solicitudes por prioridad' after a map turn", async () => {
    vi.mocked(findQuestionValues).mockClear();
    const { llm, requests } = createLlm([
      JSON.stringify({
        action: "reply",
        text: "Conéctate para ver mapas guardados.",
      }),
      JSON.stringify({
        action: "run_query",
        args: {
          sql: 'SELECT * FROM "t0"',
          summary: "Filtered Solicitudes.",
        },
      }),
      JSON.stringify({ action: "reply", text: "Listo." }),
    ]);
    const agent = createOfflineDataAgent({
      datasets: [SOLICITUDES],
      host: createHost(),
      llm,
      models: { answer: "answer-model", router: "router-model" },
      contextWindow: 8192,
      today: "2026-12-22",
    });

    await agent.ask({ message: "¿Y un mapa de dónde vienen las solicitudes?" });
    const secondStart = requests.length;
    await agent.ask({ message: "Filtra Solicitudes por prioridad" });

    const secondFirstAnswer = requests
      .slice(secondStart)
      .find(propEq("modelId", "answer-model"));
    expect(
      _hasActionKind({ request: secondFirstAnswer, action: "run_query" }),
    ).toBe(true);
    expect(
      _hasActionKind({ request: secondFirstAnswer, action: "reply" }),
    ).toBe(false);
    expect(findQuestionValues).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        question: "Filtra Solicitudes por prioridad",
      }),
    );
  });

  it("keeps plain reconnect schema without value matching for positive bare dataset selections after a map turn", async () => {
    const selections = [
      "Solicitudes",
      "Solicitudes.csv",
      "Usa Solicitudes",
      "the Requests dataset",
    ];
    for (const selection of selections) {
      vi.mocked(findQuestionValues).mockClear();
      const { llm, requests } = createLlm([
        JSON.stringify({
          action: "reply",
          text: "Reconnect to discover or add saved maps.",
        }),
      ]);
      const agent = createOfflineDataAgent({
        datasets: [SOLICITUDES, REQUESTS],
        host: createHost(),
        llm,
        models: { answer: "answer-model", router: "router-model" },
        contextWindow: 8192,
        today: "2026-12-22",
      });

      await agent.ask({
        message: buildAgentTurnText({
          message: `Earlier in this conversation:\nUser: ¿Y un mapa de dónde vienen las solicitudes?\nAssistant: ¿Con qué conjunto de datos?\n\n${selection}`,
          pageBlock: DASHBOARD_PAGE,
        }),
        askOptions: {
          latestUserText: selection,
          previousUserText: "¿Y un mapa de dónde vienen las solicitudes?",
        },
      });

      const firstAnswer = requests.find(propEq("modelId", "answer-model"));
      expect(_hasActionKind({ request: firstAnswer, action: "reply" })).toBe(
        true,
      );
      expect(
        _hasActionKind({
          request: firstAnswer,
          action: "add_dashboard_block",
        }),
      ).toBe(false);
      expect(findQuestionValues).not.toHaveBeenCalled();
    }
  });

  it("matches dataset names starting with articles or ending with wrapper words without eating filter queries", async () => {
    const datasets = [LOS_ANGELES, PROJECT_ONE, SALES_DATASET];
    const datasetNames = datasets.map(prop("name"));
    const positiveChoices = [
      "Los Angeles",
      "Usa Los Angeles.csv",
      "Use the Los Angeles dataset",
      "Project One",
      "Sales Dataset",
      "Use Sales Dataset",
    ];
    for (const choice of positiveChoices) {
      expect(isOfflineMapFollowUp({ message: choice, datasetNames })).toBe(
        true,
      );
      vi.mocked(findQuestionValues).mockClear();
      const { llm, requests } = createLlm([
        '{"action":"reply","text":"Reconnect to discover or add saved maps."}',
      ]);
      const agent = createOfflineDataAgent({
        datasets,
        host: createHost(),
        llm,
        models: { answer: "answer-model", router: "router-model" },
        contextWindow: 8192,
        today: "2026-12-22",
      });
      await agent.ask({
        message: buildAgentTurnText({
          message: choice,
          pageBlock: DASHBOARD_PAGE,
        }),
        askOptions: {
          latestUserText: choice,
          previousUserText: "¿Y un mapa de dónde vienen las solicitudes?",
        },
      });
      const firstAnswer = requests.find(propEq("modelId", "answer-model"));
      expect(_hasActionKind({ request: firstAnswer, action: "reply" })).toBe(
        true,
      );
      expect(
        _hasActionKind({ request: firstAnswer, action: "add_dashboard_block" }),
      ).toBe(false);
      expect(findQuestionValues).not.toHaveBeenCalled();
    }

    const negativeQueries = [
      "Filtra Los Angeles por prioridad",
      "Filter Los Angeles by priority",
      "Chart Los Angeles",
    ];
    for (const query of negativeQueries) {
      expect(isOfflineMapFollowUp({ message: query, datasetNames })).toBe(
        false,
      );
      vi.mocked(findQuestionValues).mockClear();
      const { llm, requests } = createLlm([
        '{"action":"run_query","args":{"sql":"SELECT * FROM \\"t0\\"","summary":"Filtered."}}',
        '{"action":"reply","text":"Done."}',
      ]);
      const agent = createOfflineDataAgent({
        datasets,
        host: createHost(),
        llm,
        models: { answer: "answer-model", router: "router-model" },
        contextWindow: 8192,
        today: "2026-12-22",
      });
      await agent.ask({
        message: query,
        askOptions: {
          latestUserText: query,
          previousUserText: "¿Y un mapa de dónde vienen las solicitudes?",
        },
      });
      const firstAnswer = requests.find(propEq("modelId", "answer-model"));
      expect(
        _hasActionKind({ request: firstAnswer, action: "run_query" }),
      ).toBe(true);
      expect(_hasActionKind({ request: firstAnswer, action: "reply" })).toBe(
        false,
      );
      expect(findQuestionValues).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ question: query }),
      );
    }
  });
});
