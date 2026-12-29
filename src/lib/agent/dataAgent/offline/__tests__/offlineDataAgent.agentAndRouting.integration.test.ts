import { describe, expect, it, vi } from "vitest";
import { createAgentStepListener } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/createAgentStepListener/createAgentStepListener";
import {
  createHost,
  createLlm,
  US,
  WORLD,
} from "@/lib/agent/dataAgent/offline/__tests__/offlineDataAgent.fixtures";
import { routeOfflineMessageByRules } from "@/lib/agent/dataAgent/offline/classifyOfflineMessageHelpers/classifyOfflineMessageHelpers";
import { createOfflineDataAgent } from "@/lib/agent/dataAgent/offline/createOfflineDataAgent/createOfflineDataAgent";
import type { ChatTurnStep } from "@/components/ChatPanel/ChatTurnProgress/ChatTurnStep.types";

vi.mock(
  "@/lib/agent/dataAgent/offline/classifyOfflineMessageHelpers/classifyOfflineMessageHelpers",
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import("@/lib/agent/dataAgent/offline/classifyOfflineMessageHelpers/classifyOfflineMessageHelpers")
      >();
    return {
      ...actual,
      classifyOfflineMessage: vi.fn(actual.classifyOfflineMessage),
    };
  },
);

vi.mock(
  "@/lib/agent/dataAgent/offline/findQuestionValues/findQuestionValues",
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import("@/lib/agent/dataAgent/offline/findQuestionValues/findQuestionValues")
      >();
    return {
      ...actual,
      findQuestionValues: vi.fn(actual.findQuestionValues),
    };
  },
);

describe("createOfflineDataAgent", () => {
  const MODELS = { answer: "answer-model", router: "router-model" };

  it("keeps one system prompt across questions so it stays cached", async () => {
    const { llm, requests } = createLlm([
      '{"action":"run_query","args":{"sql":"SELECT 1 FROM \\"t0\\"","summary":"Ohio."}}',
      '{"action":"reply","text":"Done."}',
      '{"action":"run_query","args":{"sql":"SELECT 2 FROM \\"t0\\"","summary":"Utah."}}',
      '{"action":"reply","text":"Done."}',
    ]);
    const agent = createOfflineDataAgent({
      datasets: [US, WORLD],
      host: createHost(),
      llm,
      models: MODELS,
      contextWindow: 8192,
      today: "2026-11-07",
    });

    await agent.ask({ message: "How many cases in Ohio?" });
    await agent.ask({ message: "How many cases in Georgia?" });

    const firstCall = requests[0]!.messages;
    const laterCall = requests[2]!.messages;
    expect(laterCall.slice(0, firstCall.length)).toEqual(firstCall);
  });

  it("makes a data question run a query, then shows the model its rows", async () => {
    const { llm, requests } = createLlm([
      '{"action":"run_query","args":{"sql":"SELECT 1 FROM \\"t0\\"","summary":"All cases."}}',
      '{"action":"reply","text":"There were 42 cases."}',
    ]);
    const agent = createOfflineDataAgent({
      datasets: [US, WORLD],
      host: createHost(),
      llm,
      models: MODELS,
      contextWindow: 8192,
      today: "2026-11-07",
    });

    const reply = await agent.ask({ message: "How many cases in Ohio?" });

    expect(requests[0]?.modelId).toBe("answer-model");
    expect(JSON.stringify(requests[0]?.jsonSchema)).not.toContain('"reply"');
    expect(JSON.stringify(requests[1]?.jsonSchema)).toContain('"reply"');
    expect(requests[1]?.messages.at(-1)?.content).toContain("cases\n42");
    expect(reply.text).toBe("There were 42 cases.");
  });

  it("asks the router model only when rules cannot tell", async () => {
    const { llm, requests } = createLlm([
      '{"route":"chat"}',
      '{"action":"reply","text":"It is a virus."}',
    ]);
    const agent = createOfflineDataAgent({
      datasets: [US],
      host: createHost(),
      llm,
      models: MODELS,
      contextWindow: 8192,
      today: "2026-11-07",
    });

    const reply = await agent.ask({ message: "covid in a few words" });

    expect(requests[0]?.modelId).toBe("router-model");
    expect(JSON.stringify(requests[1]?.jsonSchema)).toContain('"reply"');
    expect(reply.text).toBe("It is a virus.");
  });

  it("lets a greeting be answered in words without asking the router", async () => {
    const { llm, requests } = createLlm(['{"action":"reply","text":"Hello!"}']);
    const agent = createOfflineDataAgent({
      datasets: [US],
      host: createHost(),
      llm,
      models: MODELS,
      contextWindow: 8192,
      today: "2026-11-07",
    });

    const reply = await agent.ask({ message: "hi there" });

    expect(requests).toHaveLength(1);
    expect(JSON.stringify(requests[0]?.jsonSchema)).toContain('"reply"');
    expect(reply.text).toBe("Hello!");
  });

  it("never starts answering after a stop during dataset profiling", async () => {
    const profile = Promise.withResolvers<string[]>();
    const { llm, requests } = createLlm(['{"action":"reply","text":"Hello!"}']);
    const host = createHost({
      readColumnValues: vi.fn(() => {
        return profile.promise;
      }),
    });
    const agent = createOfflineDataAgent({
      datasets: [US],
      host,
      llm,
      models: MODELS,
      contextWindow: 8192,
      today: "2026-11-07",
    });
    const controller = new AbortController();
    const reply = agent.ask({
      message: "hi there",
      signal: controller.signal,
    });

    expect(host.readColumnValues).toHaveBeenCalled();
    controller.abort();
    profile.resolve(["120|0|2020-01-01|2020-12-31"]);

    await expect(reply).rejects.toMatchObject({ name: "AbortError" });
    expect(requests).toEqual([]);
  });

  it("rejects with the engine's error when the local model fails", async () => {
    const agent = createOfflineDataAgent({
      datasets: [US],
      host: createHost(),
      llm: {
        complete: async () => {
          throw new Error(
            "Prompt tokens exceed context window size: number of prompt tokens: 9000",
          );
        },
      },
      models: { answer: "answer-model" },
      contextWindow: 8192,
      today: "2026-11-07",
    });

    // The chat turns this message into its "too long" reply.
    await expect(agent.ask({ message: "hi there" })).rejects.toThrow(
      /context window/,
    );
  });

  it("answers an offline Spanish map request with reconnect guidance and a dataset link", async () => {
    const host = createHost({ addDashboardBlock: vi.fn() });
    const { llm, requests } = createLlm([
      '{"action":"reply","text":"Conéctate para ver o añadir mapas guardados."}',
    ]);
    const agent = createOfflineDataAgent({
      datasets: [US],
      host,
      llm,
      models: MODELS,
      contextWindow: 8192,
      today: "2026-11-07",
      workspaceSlug: "acme",
    });

    const spanishReply = await agent.ask({
      message: "¿Y un mapa de dónde vienen las solicitudes?",
    });
    const firstPrompt = requests[0]?.messages[0]?.content ?? "";

    expect(firstPrompt).toMatch(/reconnect/i);
    expect(firstPrompt).toContain(`/acme/map?datasetId=${US.id}`);
    expect(JSON.stringify(requests[0]?.jsonSchema)).toContain('"reply"');
    expect(JSON.stringify(requests[0]?.jsonSchema)).not.toContain("mapId");
    expect(spanishReply.text).toContain("Conéctate");
    expect(host.addDashboardBlock).not.toHaveBeenCalled();
    expect(host.showQuery).not.toHaveBeenCalled();
  });

  it("keeps an offline map follow-up on reconnect guidance without add_dashboard_block", async () => {
    const host = createHost({ addDashboardBlock: vi.fn() });
    const { llm, requests } = createLlm([
      '{"action":"reply","text":"Conéctate para ver o añadir mapas guardados."}',
      '{"action":"reply","text":"Reconnect to discover or add saved maps."}',
    ]);
    const agent = createOfflineDataAgent({
      datasets: [US],
      host,
      llm,
      models: MODELS,
      contextWindow: 8192,
      today: "2026-11-07",
      workspaceSlug: "acme",
    });

    await agent.ask({
      message: "¿Y un mapa de dónde vienen las solicitudes?",
    });
    const followUpStart = requests.length;
    const followUp = await agent.ask({
      message: "Add it to the Budget dashboard",
    });
    const followUpSchema = JSON.stringify(
      requests[followUpStart]?.jsonSchema ?? {},
    );
    expect(followUpSchema).toContain('"reply"');
    expect(followUpSchema).not.toContain("add_dashboard_block");
    expect(followUp.text).toContain("Reconnect");
    expect(host.addDashboardBlock).not.toHaveBeenCalled();
  });

  it("runs a later data question after an offline map request", async () => {
    const host = createHost({ addDashboardBlock: vi.fn() });
    const { llm, requests } = createLlm([
      '{"action":"reply","text":"Conéctate para ver o añadir mapas guardados."}',
      '{"action":"run_query","args":{"sql":"SELECT 1 FROM \\"t0\\"","summary":"Ohio."}}',
      '{"action":"reply","text":"There were 42 cases."}',
    ]);
    const agent = createOfflineDataAgent({
      datasets: [US],
      host,
      llm,
      models: MODELS,
      contextWindow: 8192,
      today: "2026-11-07",
      workspaceSlug: "acme",
    });

    await agent.ask({
      message: "¿Y un mapa de dónde vienen las solicitudes?",
    });
    const dataStart = requests.length;
    const dataReply = await agent.ask({ message: "How many cases in Ohio?" });
    expect(JSON.stringify(requests[dataStart]?.jsonSchema ?? {})).not.toContain(
      '"reply"',
    );
    expect(dataReply.text).toBe("There were 42 cases.");
    expect(host.showQuery).toHaveBeenCalledTimes(1);
  });

  it("permits a plain offline map reply even when no router model is configured", async () => {
    const host = createHost({ addDashboardBlock: vi.fn() });
    const { llm, requests } = createLlm([
      '{"action":"reply","text":"Reconnect to add saved maps to your dashboard."}',
    ]);
    const agent = createOfflineDataAgent({
      datasets: [US],
      host,
      llm,
      models: { answer: "answer-model" },
      contextWindow: 8192,
      today: "2026-11-07",
      workspaceSlug: "acme",
    });

    const reply = await agent.ask({
      message: "Add the Origins map to the Budget dashboard",
    });

    expect(JSON.stringify(requests[0]?.jsonSchema)).toContain('"reply"');
    expect(JSON.stringify(requests[0]?.jsonSchema)).not.toContain("mapId");
    expect(reply.text).toContain("Reconnect");
    expect(host.addDashboardBlock).not.toHaveBeenCalled();
    expect(host.showQuery).not.toHaveBeenCalled();
  });

  it("returns a reconnect reply for an offline map request", async () => {
    const host = createHost({ addDashboardBlock: vi.fn() });
    const { llm, requests } = createLlm([
      '{"action":"reply","text":"Reconnect to use saved maps."}',
    ]);
    const agent = createOfflineDataAgent({
      datasets: [US],
      host,
      llm,
      models: MODELS,
      contextWindow: 8192,
      today: "2026-11-07",
      workspaceSlug: "acme",
    });

    const first = await agent.ask({ message: "show a map of total requests" });
    expect(first.text).toContain("Reconnect");
    expect(JSON.stringify(requests[0]?.jsonSchema)).toContain('"reply"');
    expect(JSON.stringify(requests[0]?.jsonSchema)).not.toContain(
      "add_dashboard_block",
    );
  });

  it("leaves map mode on later Spanish, table, and heading turns", async () => {
    const host = createHost({ addDashboardBlock: vi.fn() });
    const { llm, requests } = createLlm([
      '{"action":"reply","text":"Reconnect to use saved maps."}',
      '{"action":"run_query","args":{"sql":"SELECT 1 FROM \\"t0\\"","summary":"Yesterday."}}',
      '{"action":"reply","text":"Hubo 10."}',
      '{"action":"run_query","args":{"sql":"SELECT 1 FROM \\"t0\\"","summary":"By state."}}',
      '{"action":"reply","text":"Por estado."}',
      '{"action":"run_query","args":{"sql":"SELECT 1 FROM \\"t0\\"","summary":"Avg by region."}}',
      '{"action":"reply","text":"Promedio."}',
      '{"action":"run_query","args":{"sql":"SELECT 1 FROM \\"t0\\"","summary":"Mapa rows."}}',
      '{"action":"reply","text":"Hay 5 filas."}',
      '{"action":"add_dashboard_block","args":{"dashboard":"Budget","block":{"kind":"HeadingBlock","text":"Summary"},"summary":"Added heading."}}',
    ]);
    const agent = createOfflineDataAgent({
      datasets: [US],
      host,
      llm,
      models: MODELS,
      contextWindow: 8192,
      today: "2026-11-07",
      workspaceSlug: "acme",
    });

    await agent.ask({ message: "show a map of total requests" });

    const dataTurns = [
      "¿Cuántas solicitudes hubo ayer?",
      "¿Cuántas solicitudes hay por estado?",
      "Dame el promedio por región",
      "¿Cuántas filas tiene la tabla mapa?",
    ];
    for (const question of dataTurns) {
      const startIndex = requests.length;
      await agent.ask({ message: question });
      expect(JSON.stringify(requests[startIndex]?.jsonSchema)).not.toContain(
        '"reply"',
      );
      expect(requests[startIndex]?.messages.at(-1)?.content).toContain(
        "VALUES IN THE QUESTION",
      );
    }

    const headingStart = requests.length;
    await agent.ask({
      message: "Add a heading 'Summary' to the Budget dashboard",
    });
    expect(JSON.stringify(requests[headingStart]?.jsonSchema)).toContain(
      "add_dashboard_block",
    );
  });

  it("reports checking-values during preparation value lookups before deciding", async () => {
    const deferredLookup = Promise.withResolvers<string[]>();
    const baseHost = createHost();
    let sawLookup = false;
    const host = createHost({
      readColumnValues: vi.fn(async (sql: string) => {
        if (sql.includes("lower(") && !sawLookup) {
          sawLookup = true;
          return deferredLookup.promise;
        }
        return baseHost.readColumnValues(sql);
      }),
    });
    const { llm } = createLlm([
      '{"action":"run_query","args":{"sql":"SELECT 1 FROM \\"t0\\"","summary":"Ohio."}}',
      '{"action":"reply","text":"There were 42 cases."}',
    ]);
    const steps: ChatTurnStep[] = [];
    const agent = createOfflineDataAgent({
      datasets: [US, WORLD],
      host,
      llm,
      models: MODELS,
      contextWindow: 8192,
      today: "2026-11-07",
      onCheckingValues: () => {
        steps.push("checking-values");
      },
    });
    const unsubscribe = agent.agent.subscribe(
      createAgentStepListener((step) => {
        steps.push(step);
      }),
    );

    const askPromise = agent.ask({ message: "How many cases in Ohio?" });
    await vi.waitFor(() => {
      expect(sawLookup).toBe(true);
    });

    expect(steps).toEqual(["checking-values"]);

    deferredLookup.resolve(["Ohio"]);
    await askPromise;
    unsubscribe();

    expect(steps.slice(0, 2)).toEqual(["checking-values", "deciding"]);
  });

  it.each([
    ["plain chat reply", "hi there", ['{"action":"reply","text":"Hello!"}']],
    [
      "map request",
      "show a map of total requests",
      ['{"action":"reply","text":"Reconnect to use saved maps."}'],
    ],
    [
      "data question with no usable terms",
      "Show total",
      [
        '{"action":"run_query","args":{"sql":"SELECT 1 FROM \\"t0\\"","summary":"Total."}}',
        '{"action":"reply","text":"Total is 42."}',
      ],
    ],
  ])(
    "does not emit checking-values for a %s even when profiling reads columns",
    async (_label, message, replies) => {
      const host = createHost();
      const { llm } = createLlm(replies);
      const steps: ChatTurnStep[] = [];
      const agent = createOfflineDataAgent({
        datasets: [US],
        host,
        llm,
        models: MODELS,
        contextWindow: 8192,
        today: "2026-11-07",
        workspaceSlug: "acme",
        onCheckingValues: () => {
          steps.push("checking-values");
        },
      });
      const unsubscribe = agent.agent.subscribe(
        createAgentStepListener((step) => {
          steps.push(step);
        }),
      );

      await agent.ask({ message });
      unsubscribe();

      expect(host.readColumnValues).toHaveBeenCalled();
      expect(steps).not.toContain("checking-values");
    },
  );
});

describe("routeOfflineMessageByRules", () => {
  it.each([
    ["hi there", "chat"],
    ["Thanks!", "chat"],
    ["How do I import a file?", "chat"],
    ["thanks, now show it by week", "data"],
    ["Total covid cases in New York in 2021", "data"],
    ["covid in georgia", undefined],
    ["¿Y un mapa de dónde vienen las solicitudes?", "chat"],
    ["Add the Origins map to the Budget dashboard", "chat"],
    ["Show me a map of us", "chat"],
    ["show a map of total requests", "chat"],
    ["How many rows have map type A?", "data"],
    ["Total map counts by state", "data"],
    ["Show average map score per county", "data"],
    ["¿Cuántas filas tiene la tabla mapa?", "data"],
    ["¿Cuántas solicitudes hubo ayer?", "data"],
    ["¿Cuántas solicitudes hay por estado?", "data"],
    ["Dame el promedio por región", "data"],
  ])("routes %j as %s", (message, route) => {
    expect(
      routeOfflineMessageByRules({ message, datasetNames: ["us.csv"] }),
    ).toBe(route);
  });
});
