/** Tests offline map intent, Unicode follow-ups, and recap isolation. */
import { describe, expect, it, vi } from "vitest";
import { buildAgentTurnText } from "$/agent/pageContext/buildAgentTurnText";
import {
  isOfflineMapFollowUp,
  isOfflineMapRequest,
  routeOfflineMessageByRules,
} from "@/lib/agent/dataAgent/offline/classifyOfflineMessage/classifyOfflineMessage";
import { createOfflineDataAgent } from "@/lib/agent/dataAgent/offline/createOfflineDataAgent/createOfflineDataAgent";
import { findQuestionValues } from "@/lib/agent/dataAgent/offline/findQuestionValues/findQuestionValues";
import {
  createHost,
  createLlm,
  US,
} from "@/lib/agent/dataAgent/offline/__tests__/offlineDataAgent.fixtures";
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

const DASHBOARD_PAGE =
  "<current_page>\nDashboard: Operations\n</current_page>";

function _hasActionKind(options: {
  request: LocalLlmRequest | undefined;
  action: "reply" | "run_query";
}): boolean {
  return JSON.stringify(options.request?.jsonSchema ?? {}).includes(
    `"${options.action}"`,
  );
}

function _offersDashboardTool(request: LocalLlmRequest | undefined): boolean {
  return JSON.stringify(request?.jsonSchema ?? {}).includes(
    "add_dashboard_block",
  );
}

describe("offline map intent classification and Unicode follow-ups", () => {
  it("prioritizes visualization phrases over generic words and keeps grouping/table queries as data", () => {
    expect(isOfflineMapRequest("Muestra estos registros en un mapa")).toBe(
      true,
    );
    expect(isOfflineMapRequest("show a map of total requests")).toBe(true);
    expect(isOfflineMapRequest("Show total by map")).toBe(false);
    expect(isOfflineMapRequest("¿Cuántas filas tiene la tabla mapa?")).toBe(
      false,
    );
    expect(
      routeOfflineMessageByRules("Muestra estos registros en un mapa", [
        "requests.csv",
      ]),
    ).toBe("chat");
    expect(
      routeOfflineMessageByRules("Show total by map", ["requests.csv"]),
    ).toBe("data");
  });

  it.each([
    "show it",
    "Sí",
    "Sí.",
    "Sí, por favor",
    "Sí, el primero",
    "Ábrelo",
    "Por favor, ábrelo",
    "Úsalo",
  ])("recognizes %j as a clear map follow-up with Unicode-safe boundaries", (reply) => {
    expect(
      isOfflineMapFollowUp({ message: reply, datasetNames: ["requests.csv"] }),
    ).toBe(true);
  });

  it.each([
    "¿Cuántas solicitudes hubo ayer?",
    "¿Cuántas solicitudes hay por estado?",
    "Dame el promedio por región",
    "¿Cuántas filas tiene la tabla mapa?",
    "Add a heading saying Summary",
    "Show total by map",
  ])("does not treat unrelated follow-up %j as a map follow-up", (message) => {
    expect(
      isOfflineMapFollowUp({
        message,
        datasetNames: ["requests.csv"],
      }),
    ).toBe(false);
  });

  it.each([
    ["with router", { answer: "answer-model", router: "router-model" }],
    ["without router", { answer: "answer-model" }],
  ])("keeps plain first-action schema without dashboard tool on 'show it' and 'Sí' after a map (%s)", async (_label, models) => {
    const { llm, requests } = createLlm([
      JSON.stringify({
        action: "reply",
        text: "Reconnect to add saved maps.",
      }),
      JSON.stringify({
        action: "reply",
        text: "Still need to reconnect for saved maps.",
      }),
      JSON.stringify({
        action: "reply",
        text: "Reconnect to open saved maps.",
      }),
    ]);
    const agent = createOfflineDataAgent({
      datasets: [US],
      host: createHost(),
      llm,
      models,
      contextWindow: 8192,
      today: "2026-12-21",
    });

    await agent.ask(
      buildAgentTurnText({
        message: "Muestra estos registros en un mapa",
        pageBlock: DASHBOARD_PAGE,
      }),
    );
    await agent.ask(
      buildAgentTurnText({
        message: "show it",
        pageBlock: DASHBOARD_PAGE,
        previousPageBlock: DASHBOARD_PAGE,
      }),
    );
    await agent.ask(
      buildAgentTurnText({
        message: "Sí",
        pageBlock: DASHBOARD_PAGE,
        previousPageBlock: DASHBOARD_PAGE,
      }),
    );

    const answerRequests = requests.filter((req) => {
      return req.modelId === "answer-model";
    });
    expect(answerRequests).toHaveLength(3);
    answerRequests.forEach((request) => {
      expect(_hasActionKind({ request, action: "reply" })).toBe(true);
      expect(_offersDashboardTool(request)).toBe(false);
    });
  });

  it("retains conversation recap for the model while classifying and matching values only on latestUserText", async () => {
    vi.mocked(findQuestionValues).mockClear();
    const { llm, requests } = createLlm([
      JSON.stringify({
        action: "run_query",
        args: {
          sql: 'SELECT COUNT(*) AS total FROM "t0"',
          summary: "Counted requests.",
        },
      }),
      JSON.stringify({ action: "reply", text: "Counted requests." }),
    ]);
    const agent = createOfflineDataAgent({
      datasets: [US],
      host: createHost(),
      llm,
      models: { answer: "answer-model", router: "router-model" },
      contextWindow: 8192,
      today: "2026-12-21",
    });

    const recapPrompt =
      "Earlier in this conversation:\nUser: ¿Y un mapa de dónde vienen las solicitudes?\nAssistant: Tengo el mapa Origins.\n\n¿Cuántas solicitudes hubo ayer?";
    await agent.ask(recapPrompt, {
      latestUserText: "¿Cuántas solicitudes hubo ayer?",
    });

    expect(findQuestionValues).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        question: "¿Cuántas solicitudes hubo ayer?",
      }),
    );
    const answerRequest = requests.find((req) => {
      return req.modelId === "answer-model";
    });
    expect(_hasActionKind({ request: answerRequest, action: "reply" })).toBe(
      false,
    );
    expect(
      _hasActionKind({ request: answerRequest, action: "run_query" }),
    ).toBe(true);
    const userMessage = answerRequest?.messages.findLast((msg) => {
      return msg.role === "user";
    });
    expect(userMessage?.content).toContain("Earlier in this conversation:");
    expect(userMessage?.content).toContain("¿Cuántas solicitudes hubo ayer?");
  });
});
