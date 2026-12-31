import { describe, expect, it, vi } from "vitest";
import {
  buildTurnTexts,
  createHost,
  createLlm,
  DASHBOARD_PAGE,
  EXPLORER_PAGE,
  US,
} from "@/lib/agent/dataAgent/offline/__tests__/offlineDataAgent.fixtures";
import { createOfflineDataAgent } from "@/lib/agent/dataAgent/offline/createOfflineDataAgent/createOfflineDataAgent";

describe("offline map requests", () => {
  const MODELS = { answer: "answer-model", router: "router-model" };

  it.each([
    ["Add a card above the map", true],
    ["Add a KPI above the map", true],
    ["Add a block below the map", true],
    ["Add a summary above the map", true],
    ["Agrega una tarjeta debajo del mapa", true],
    ["Agrega un bloque arriba del mapa", true],
    ["Agrega un resumen debajo del mapa", true],
    ["Add a heading County map", true],
    ["Add a map card to the dashboard", false],
    ["Add the KPI map to the dashboard", false],
    ["Put the map inside a card", false],
    ["Add the block group map to this dashboard", false],
    ["Add code under the map", true],
    ["Add code beneath the map", true],
    ["Add the Block Group Population Density map to this dashboard", false],
  ])("routes %j to block tools: %s", async (message, isBlock) => {
    const addDashboardBlock = vi
      .fn()
      .mockResolvedValue({ kind: "added_to_editor" });
    const { llm, requests } = createLlm(
      isBlock
        ? [
            '{"action":"add_dashboard_block","args":{"dashboard":"current","block":{"kind":"HeadingBlock","text":"Summary","level":2},"summary":"Added heading."}}',
          ]
        : ['{"action":"reply","text":"Reconnect to add saved maps."}'],
    );
    const agent = createOfflineDataAgent({
      datasets: [US],
      host: createHost({ addDashboardBlock, checkQuery: vi.fn() }),
      llm,
      models: MODELS,
      contextWindow: 8192,
      today: "2026-11-07",
      workspaceSlug: "acme",
    });
    const result = await agent.ask({
      message: buildTurnTexts([{ message, page: DASHBOARD_PAGE }])[0]!,
      askOptions: { latestUserText: message },
    });
    expect(
      JSON.stringify(requests[0]?.jsonSchema).includes("add_dashboard_block"),
    ).toBe(isBlock);
    expect(addDashboardBlock).toHaveBeenCalledTimes(isBlock ? 1 : 0);
    if (!isBlock) {
      expect(result.text).toContain("Reconnect");
      expect(requests[0]?.messages[0]?.content).toMatch(/reconnect/i);
    }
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

  it("omits add_dashboard_block on offline map turns even with dashboard context", async () => {
    const { llm, requests } = createLlm([
      '{"action":"reply","text":"Reconnect to use saved maps."}',
      '{"action":"reply","text":"Reconnect to add saved maps."}',
    ]);
    const agent = createOfflineDataAgent({
      datasets: [US],
      host: createHost(),
      llm,
      models: { answer: "answer-model", router: "router-model" },
      contextWindow: 8192,
      today: "2026-11-11",
      workspaceSlug: "acme",
    });
    const [explorerTurn, dashboardMapTurn] = buildTurnTexts([
      {
        message: "¿Y un mapa de dónde vienen las solicitudes?",
        page: EXPLORER_PAGE,
      },
      {
        message: "Add a map of cases to this dashboard",
        page: DASHBOARD_PAGE,
      },
    ]);

    await agent.ask({ message: explorerTurn! });
    await agent.ask({ message: dashboardMapTurn! });

    expect(JSON.stringify(requests[0]?.jsonSchema)).not.toContain(
      "add_dashboard_block",
    );
    expect(JSON.stringify(requests[1]?.jsonSchema)).not.toContain(
      "add_dashboard_block",
    );
    expect(JSON.stringify(requests[1]?.jsonSchema)).toContain('"reply"');
    expect(requests[1]?.messages[0]?.content).not.toMatch(
      /Never answer a data question without/i,
    );
    expect(requests[1]?.messages[0]?.content).not.toContain(
      "call add_dashboard_block",
    );

    const planNoRouter = createLlm([
      '{"action":"reply","text":"Reconnect to add saved maps."}',
    ]);
    const planAgent = createOfflineDataAgent({
      datasets: [US],
      host: createHost(),
      llm: planNoRouter.llm,
      models: { answer: "answer-model" },
      contextWindow: 8192,
      today: "2026-11-11",
      queryStyle: "plan",
      workspaceSlug: "acme",
    });
    const [planMapTurn] = buildTurnTexts([
      { message: "show a map of total requests", page: DASHBOARD_PAGE },
    ]);
    await planAgent.ask({ message: planMapTurn! });
    expect(JSON.stringify(planNoRouter.requests[0]?.jsonSchema)).toContain(
      '"reply"',
    );
    expect(JSON.stringify(planNoRouter.requests[0]?.jsonSchema)).not.toContain(
      "add_dashboard_block",
    );
    expect(planNoRouter.requests[0]?.messages[0]?.content).not.toMatch(
      /Never answer a data question without/i,
    );
  });

  it("offers add_dashboard_block again on a later heading turn", async () => {
    const { llm, requests } = createLlm([
      '{"action":"reply","text":"Reconnect to add saved maps."}',
      '{"action":"add_dashboard_block","args":{"dashboard":"current","block":{"kind":"HeadingBlock","text":"Summary"},"summary":"Added heading."}}',
    ]);
    const agent = createOfflineDataAgent({
      datasets: [US],
      host: createHost(),
      llm,
      models: { answer: "answer-model", router: "router-model" },
      contextWindow: 8192,
      today: "2026-11-11",
      workspaceSlug: "acme",
    });
    const [dashboardMapTurn, dashboardHeadingTurn] = buildTurnTexts([
      {
        message: "Add a map of cases to this dashboard",
        page: DASHBOARD_PAGE,
      },
      {
        message: "Add a heading Summary to this dashboard",
        page: DASHBOARD_PAGE,
      },
    ]);

    await agent.ask({ message: dashboardMapTurn! });
    await agent.ask({ message: dashboardHeadingTurn! });

    expect(JSON.stringify(requests[1]?.jsonSchema)).toContain(
      "add_dashboard_block",
    );
  });
});
