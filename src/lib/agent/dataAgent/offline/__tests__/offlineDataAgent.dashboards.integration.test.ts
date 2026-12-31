import { propEq } from "@avandar/utils";
import { describe, expect, it, vi } from "vitest";
import {
  buildTurnTexts,
  createHost,
  createLlm,
  DASHBOARD_ID,
  DASHBOARD_PAGE,
  US,
} from "@/lib/agent/dataAgent/offline/__tests__/offlineDataAgent.fixtures";
import { createOfflineDataAgent } from "@/lib/agent/dataAgent/offline/createOfflineDataAgent/createOfflineDataAgent";

describe("offline dashboard requests", () => {
  it("runs SQL for a latest null-count question after a schema recap", async () => {
    const sql = 'SELECT COUNT(*) FROM "t0" WHERE "cases" IS NULL';
    const { llm } = createLlm([
      JSON.stringify({
        action: "reply",
        text: "The columns are state, date, and cases.",
      }),
      JSON.stringify({
        action: "run_query",
        args: { sql, summary: "Null count." },
      }),
      JSON.stringify({ action: "reply", text: "Null count." }),
    ]);
    const events: string[] = [];
    const host = createHost({
      showQuery: vi.fn().mockImplementation(async () => {
        events.push("query");
        return { kind: "rows", columns: [{ name: "count" }], rowCount: 1 };
      }),
    });
    const agent = createOfflineDataAgent({
      datasets: [US],
      host,
      llm,
      models: { answer: "answer", router: "router" },
      contextWindow: 8192,
      today: "2026-12-21",
    });
    const first = await agent.ask({ message: "List the columns" });
    expect(first.text).toContain("columns");
    expect(host.showQuery).not.toHaveBeenCalled();
    const second = await agent.ask({
      message:
        "Earlier in this conversation:\nUser: List the columns\nAssistant: The columns are state, date, and cases.\n\nShow null counts in these two columns",
      askOptions: { latestUserText: "Show null counts in these two columns" },
    });
    events.push("reply");
    expect(host.showQuery).toHaveBeenCalledWith(
      expect.objectContaining({ sql: expect.stringContaining("COUNT(*)") }),
    );
    expect(second.text).toBe("Null count.");
    expect(events).toEqual(["query", "reply"]);
  });
  it.each([
    ["Show null counts side by side", false],
    ["Muestra valores nulos lado a lado", false],
    ["Show charts side by side", true],
    ["Muestra gráficos lado a lado", true],
    ["Show null counts in two columns", false],
    ["Mostrar valores nulos en dos columnas", false],
    ["Cuántos nulos hay en dos columnas", false],
    ["How many customers set their PIN after June?", false],
    ["Muestra estos gráficos del tablero en dos columnas", true],
    ["Muéstrame los gráficos en dos columnas", true],
    ["Inserta un encabezado arriba del tablero", true],
    ["Fija este gráfico al panel", true],
    ["Inserte un encabezado arriba del tablero", true],
    ["Fije este gráfico al panel", true],
    ["Insértame un encabezado en el tablero", true],
    ["Fijen este gráfico al panel", true],
    ["How many rows were inserted into the table?", false],
    ["How many customers reset their PIN after receiving a new card?", false],
    ["How many customers have a missing PIN?", false],
    ["Cuántos clientes tienen un PIN faltante?", false],
    ["Show these dashboard charts in two columns", true],
    ["Mostrar estos gráficos del tablero en dos columnas", true],
    ["Insert a heading at the top of the dashboard", true],
    ["Pin this chart to the dashboard", true],
    ["How many users pinned this dashboard last week?", false],
    ["How many customers entered an invalid PIN this week on the card?", false],
    ["How many PINs were reset on this card?", false],
    ["Pin the sales chart to the dashboard", true],
    ["Pin the sales chart to the dashboard above the table", true],
    ["How many users pin this dashboard?", false],
    ["How many users pin the sales chart to the dashboard?", false],
    ["Pin that to my dashboard", true],
  ])("enforces query or reply permission for %s", async (message, edit) => {
    const { llm, requests } = createLlm(
      edit
        ? [
            JSON.stringify({
              action: "reply",
              text: "I can place them above or below.",
            }),
          ]
        : [
            JSON.stringify({
              action: "run_query",
              args: { sql: 'SELECT COUNT(*) FROM "t0"', summary: "Count." },
            }),
            JSON.stringify({ action: "reply", text: "Count." }),
          ],
    );
    const host = createHost();
    const answer = llm.complete;
    llm.complete = (request) => {
      return request.modelId === "router"
        ? Promise.resolve({
            text: '{"route":"data"}',
            promptTokens: 1,
            completionTokens: 1,
          })
        : answer(request);
    };
    const agent = createOfflineDataAgent({
      datasets: [US],
      host,
      llm,
      models: { answer: "answer", router: "router" },
      contextWindow: 8192,
      today: "2026-12-21",
    });
    const text = buildTurnTexts([{ message, page: DASHBOARD_PAGE }])[0]!;
    const reply = await agent.ask({
      message: text,
      askOptions: { latestUserText: message },
    });
    expect(
      JSON.stringify(
        requests.find(propEq("modelId", "answer"))?.jsonSchema,
      ).includes('"reply"'),
    ).toBe(edit);
    if (edit) {
      expect(host.showQuery).not.toHaveBeenCalled();
      expect(reply.text).toBe("I can place them above or below.");
    } else {
      expect(host.showQuery).toHaveBeenCalledOnce();
      expect(reply.text).toBe("Count.");
    }
  });

  it.each([
    "Pin the sales chart to the dashboard above the table",
    "Pin this to the Budget dashboard above the table",
  ])("asks which table first when two tables fit: %s", async (message) => {
    const { llm, requests } = createLlm([
      JSON.stringify({
        action: "reply",
        text: "Which table, first or second?",
      }),
    ]);
    const addDashboardBlock = vi.fn();
    const host = createHost({ addDashboardBlock });
    const agent = createOfflineDataAgent({
      datasets: [US],
      host,
      llm,
      models: { answer: "answer" },
      contextWindow: 8192,
      today: "2026-12-21",
    });
    const tile = {
      title: "Cases",
      chartType: "table",
      sql: 'SELECT 1 FROM "t0"',
    } as const;
    const text = buildTurnTexts([
      {
        message,
        page: {
          app: "dashboard",
          dashboard: {
            id: DASHBOARD_ID,
            name: "Budget",
            tiles: [tile, { ...tile, title: "Deaths" }],
          },
        },
      },
    ])[0]!;

    const reply = await agent.ask({
      message: text,
      askOptions: { latestUserText: message },
    });

    expect(reply.text).toBe("Which table, first or second?");
    expect(requests).toHaveLength(1);
    expect(JSON.stringify(requests[0]?.jsonSchema)).toContain('"reply"');
    expect(host.showQuery).not.toHaveBeenCalled();
    expect(addDashboardBlock).not.toHaveBeenCalled();
  });
});
