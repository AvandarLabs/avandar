/** Tests offline map intent, Unicode follow-ups, and recap isolation. */
import { propEq } from "@avandar/utils";
import { describe, expect, it, vi } from "vitest";
import { buildAgentTurnText } from "$/agent/pageContext/buildAgentTurnText";
import {
  createHost,
  createLlm,
  US,
} from "@/lib/agent/dataAgent/offline/__tests__/offlineDataAgent.fixtures";
import {
  isOfflineMapFollowUp,
  isOfflineMapRequest,
  routeOfflineMessageByRules,
} from "@/lib/agent/dataAgent/offline/classifyOfflineMessageHelpers/classifyOfflineMessageHelpers";
import { createOfflineDataAgent } from "@/lib/agent/dataAgent/offline/createOfflineDataAgent/createOfflineDataAgent";
import { findQuestionValues } from "@/lib/agent/dataAgent/offline/findQuestionValues/findQuestionValues";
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

const DASHBOARD_PAGE = "<current_page>\nDashboard: Operations\n</current_page>";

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
      routeOfflineMessageByRules({
        message: "Muestra estos registros en un mapa",
        datasetNames: ["requests.csv"],
      }),
    ).toBe("chat");
    expect(
      routeOfflineMessageByRules({
        message: "Show total by map",
        datasetNames: ["requests.csv"],
      }),
    ).toBe("data");
  });

  it.each([
    "show it",
    "Yes, add it",
    "Add it to the Budget dashboard",
    "Put it on my dashboard",
    "Sí",
    "Sí.",
    "Sí, por favor",
    "Sí, el primero",
    "Sí, añádelo al panel",
    "Añádelo al tablero",
    "Ábrelo",
    "Por favor, ábrelo",
    "Úsalo",
  ])(
    "recognizes %j as a clear map follow-up with Unicode-safe boundaries",
    (reply) => {
      expect(
        isOfflineMapFollowUp({
          message: reply,
          datasetNames: ["requests.csv"],
        }),
      ).toBe(true);
    },
  );

  it.each([
    "¿Cuántas solicitudes hubo ayer?",
    "¿Cuántas solicitudes hay por estado?",
    "Dame el promedio por región",
    "¿Cuántas filas tiene la tabla mapa?",
    "Add a heading saying Summary",
    "Add a heading to the Budget dashboard",
    "Add a chart to my dashboard",
    "Show total by map",
    "Show it by state",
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
  ])(
    "keeps plain first-action schema without dashboard tool on destination and assent follow-ups (%s)",
    async (_label, models) => {
      const followUps = [
        "show it",
        "Yes, add it",
        "Add it to the Budget dashboard",
        "Put it on my dashboard",
        "Sí",
        "Sí, añádelo al panel",
        "Añádelo al tablero",
      ];
      const { llm, requests } = createLlm(
        Array.from({ length: followUps.length + 1 }, () => {
          return JSON.stringify({
            action: "reply",
            text: "Reconnect to add saved maps.",
          });
        }),
      );
      const agent = createOfflineDataAgent({
        datasets: [US],
        host: createHost(),
        llm,
        models,
        contextWindow: 8192,
        today: "2026-12-21",
      });

      await agent.ask({
        message: buildAgentTurnText({
          message: "Muestra estos registros en un mapa",
          pageBlock: DASHBOARD_PAGE,
        }),
      });
      for (const followUp of followUps) {
        const startIndex = requests.length;
        await agent.ask({
          message: buildAgentTurnText({
            message: followUp,
            pageBlock: DASHBOARD_PAGE,
            previousPageBlock: DASHBOARD_PAGE,
          }),
        });
        const firstAnswer = requests
          .slice(startIndex)
          .find(propEq("modelId", "answer-model"));
        expect(_hasActionKind({ request: firstAnswer, action: "reply" })).toBe(
          true,
        );
        expect(_offersDashboardTool(firstAnswer)).toBe(false);
      }
    },
  );

  it.each([
    ["Add a heading named Map of cases to this dashboard", true],
    ["Add the Origins map to this dashboard", false],
    ["Add code under the map", true],
    ["Add code beneath the map", true],
    ["Add the Block Group Population Density map to this dashboard", false],
  ])(
    "offers the same follow-up tools live and restored after %j",
    async (previous, offered) => {
      const latest = "Pin it to the Budget dashboard";
      const makeAgent = () => {
        const { llm, requests } = createLlm([
          '{"action":"reply","text":"Reconnect to add saved maps."}',
          '{"action":"reply","text":"Reconnect to add saved maps."}',
        ]);
        return {
          requests,
          agent: createOfflineDataAgent({
            datasets: [US],
            host: createHost(),
            llm,
            models: { answer: "answer-model" },
            contextWindow: 8192,
            today: "2026-12-21",
          }),
        };
      };
      const warm = makeAgent();
      await warm.agent.ask({
        message: buildAgentTurnText({
          message: previous,
          pageBlock: DASHBOARD_PAGE,
        }),
        askOptions: { latestUserText: previous },
      });
      const index = warm.requests.length;
      await warm.agent.ask({
        message: buildAgentTurnText({
          message: latest,
          pageBlock: DASHBOARD_PAGE,
        }),
        askOptions: { latestUserText: latest },
      });
      const restored = makeAgent();
      await restored.agent.ask({
        message: buildAgentTurnText({
          message: latest,
          pageBlock: DASHBOARD_PAGE,
        }),
        askOptions: { latestUserText: latest, previousUserText: previous },
      });
      expect(_offersDashboardTool(warm.requests[index])).toBe(offered);
      expect(_offersDashboardTool(restored.requests[0])).toBe(offered);
      if (!offered) {
        expect(restored.requests[0]?.messages[0]?.content).toMatch(
          /reconnect/i,
        );
        expect(warm.requests[index]?.messages[0]?.content).toMatch(
          /reconnect/i,
        );
      }
    },
  );

  it("inherits only the immediately preceding structured map intent on a fresh offline session", async () => {
    const recapPrompt =
      "Earlier in this conversation:\nUser: ¿Y un mapa de dónde vienen las solicitudes?\nAssistant: Tengo el mapa Origins.\n\n";
    const mapFollowUps = [
      "show it",
      "Sí, por favor",
      "Sí, añádelo al panel",
      "Add it to the Budget dashboard",
    ];

    for (const followUp of mapFollowUps) {
      vi.mocked(findQuestionValues).mockClear();
      const { llm, requests } = createLlm([
        JSON.stringify({
          action: "reply",
          text: "Reconnect to add saved maps.",
        }),
      ]);
      const agent = createOfflineDataAgent({
        datasets: [US],
        host: createHost(),
        llm,
        models: { answer: "answer-model", router: "router-model" },
        contextWindow: 8192,
        today: "2026-12-21",
      });

      await agent.ask({
        message: buildAgentTurnText({
          message: `${recapPrompt}${followUp}`,
          pageBlock: DASHBOARD_PAGE,
        }),
        askOptions: {
          latestUserText: followUp,
          previousUserText: "¿Y un mapa de dónde vienen las solicitudes?",
        },
      });

      const firstAnswer = requests.find(propEq("modelId", "answer-model"));
      expect(_hasActionKind({ request: firstAnswer, action: "reply" })).toBe(
        true,
      );
      expect(_offersDashboardTool(firstAnswer)).toBe(false);
      expect(findQuestionValues).not.toHaveBeenCalled();
    }

    // No prior map or an intervening unrelated turn must not enter map mode.
    const { llm: noMapLlm, requests: noMapRequests } = createLlm([
      '{"route":"data"}',
      JSON.stringify({
        action: "run_query",
        args: {
          sql: 'SELECT COUNT(*) AS total FROM "t0"',
          summary: "Counted.",
        },
      }),
      JSON.stringify({ action: "reply", text: "Done." }),
    ]);
    const noMapAgent = createOfflineDataAgent({
      datasets: [US],
      host: createHost(),
      llm: noMapLlm,
      models: { answer: "answer-model", router: "router-model" },
      contextWindow: 8192,
      today: "2026-12-21",
    });
    await noMapAgent.ask({
      message: `${recapPrompt}Sí`,
      askOptions: {
        latestUserText: "Sí",
        previousUserText: "¿Cuántas solicitudes hubo ayer?",
      },
    });
    const noMapAnswer = noMapRequests.find(propEq("modelId", "answer-model"));
    expect(_hasActionKind({ request: noMapAnswer, action: "reply" })).toBe(
      false,
    );
    expect(_hasActionKind({ request: noMapAnswer, action: "run_query" })).toBe(
      true,
    );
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
    await agent.ask({
      message: recapPrompt,
      askOptions: {
        latestUserText: "¿Cuántas solicitudes hubo ayer?",
      },
    });

    expect(findQuestionValues).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        question: "¿Cuántas solicitudes hubo ayer?",
      }),
    );
    const answerRequest = requests.find(propEq("modelId", "answer-model"));
    expect(_hasActionKind({ request: answerRequest, action: "reply" })).toBe(
      false,
    );
    expect(
      _hasActionKind({ request: answerRequest, action: "run_query" }),
    ).toBe(true);
    const userMessage = answerRequest?.messages.findLast((message) => {
      return message.role === "user";
    });
    expect(userMessage?.content).toContain("Earlier in this conversation:");
    expect(userMessage?.content).toContain("¿Cuántas solicitudes hubo ayer?");
  });
});
