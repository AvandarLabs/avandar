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

describe("createOfflineDataAgent progress steps", () => {
  const MODELS = { answer: "answer-model", router: "router-model" };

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
