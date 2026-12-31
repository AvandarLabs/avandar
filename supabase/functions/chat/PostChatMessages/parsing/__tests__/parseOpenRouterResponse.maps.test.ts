/** Tests which Map blocks the hosted chat accepts from the model. */
import { parseOpenRouterResponse } from "@sbfn/chat/PostChatMessages/parsing/parseOpenRouterResponse.ts";
import { describe, expect, it } from "vitest";

const CHOLERA_ID = "0f2c9f3e-aaaa-4bbb-8ccc-ddddeeeeffff";

describe("parseOpenRouterResponse Map blocks", () => {
  it("rejects Map dashboard blocks when no allowed map set is supplied", () => {
    const parsed = parseOpenRouterResponse({
      message: {
        tool_calls: [
          {
            function: {
              name: "addDashboardBlock",
              arguments: JSON.stringify({
                kind: "Map",
                mapId: "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa",
              }),
            },
          },
        ],
      },
      attemptText: 'Added! ```sql SELECT 1 FROM "t0"```',
      lastUserPrompt: "add map",
      priorClarifications: 0,
      columns: [],
      datasets: [{ id: CHOLERA_ID, name: "Cholera cases" }],
    });

    expect(parsed.dashboardBlock).toBeUndefined();
    expect(parsed.generatedSql).toBeUndefined();
    expect(parsed.text).toBe("");
    expect(parsed.mapUnavailable).toBe(true);
  });

  it("keeps a sole authorized Map block and drops stray prose and SQL fences", () => {
    const mapId = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
    const parsed = parseOpenRouterResponse({
      message: {
        tool_calls: [
          {
            function: {
              name: "addDashboardBlock",
              arguments: JSON.stringify({ kind: "Map", mapId }),
            },
          },
        ],
      },
      attemptText: 'Added "Fake"!\n```sql\nSELECT 1 FROM "t0"\n```',
      lastUserPrompt: "add map",
      priorClarifications: 0,
      columns: [],
      datasets: [{ id: CHOLERA_ID, name: "Cholera cases" }],
      allowedMapIds: new Set([mapId]),
    });

    expect(parsed.dashboardBlock).toEqual({ kind: "Map", mapId });
    expect(parsed.generatedSql).toBeUndefined();
    expect(parsed.text).toBe("");
    expect(parsed.mapUnavailable).toBeUndefined();
  });

  it("keeps the placement of an authorized Map block", () => {
    const mapId = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
    const parsed = parseOpenRouterResponse({
      message: {
        tool_calls: [
          {
            function: {
              name: "addDashboardBlock",
              arguments: JSON.stringify({
                kind: "Map",
                mapId,
                position: { after: "b2" },
              }),
            },
          },
        ],
      },
      attemptText: "",
      lastUserPrompt: "put the map after the second block",
      priorClarifications: 0,
      columns: [],
      app: "dashboards",
      dashboardId: "dashboard-1",
      allowedMapIds: new Set([mapId]),
    });

    expect(parsed.dashboardBlock).toEqual({
      kind: "Map",
      mapId,
      position: { after: "b2" },
    });
  });

  it("rejects an authorized Map block on a route that cannot add blocks", () => {
    const mapId = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
    const parsed = parseOpenRouterResponse({
      message: {
        tool_calls: [
          {
            function: {
              name: "addDashboardBlock",
              arguments: JSON.stringify({ kind: "Map", mapId }),
            },
          },
        ],
      },
      attemptText: "",
      lastUserPrompt: "add the map",
      priorClarifications: 0,
      columns: [],
      app: "dashboards",
      allowedMapIds: new Set([mapId]),
    });

    expect(parsed.dashboardBlock).toBeUndefined();
    expect(parsed.dashboardEditRejected).toEqual({
      kind: "insert",
      reason: "unavailable",
    });
  });

  it("rejects mixed SQL/Map, duplicate Map, whitespace-padded, and malformed Map calls without SQL or narration", () => {
    const mapId = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
    const allowedMapIds = new Set([mapId]);
    const toolCall = (options: { name: string; rawArgs: string }) => {
      return {
        function: { name: options.name, arguments: options.rawArgs },
      };
    };
    const sqlCall = toolCall({
      name: "generateSql",
      rawArgs: JSON.stringify({ sql: 'SELECT 1 FROM "t0"' }),
    });
    const mapCall = (kind: string) => {
      return toolCall({
        name: "addDashboardBlock",
        rawArgs: JSON.stringify({ kind, mapId }),
      });
    };
    const cases = [
      { calls: [sqlCall, mapCall("Map")], allowedMapIds },
      { calls: [mapCall("Map"), mapCall("Map")], allowedMapIds },
      { calls: [sqlCall, mapCall(" Map ")], allowedMapIds },
      { calls: [mapCall(" Map ")], allowedMapIds: undefined },
      {
        calls: [
          toolCall({
            name: "addDashboardBlock",
            rawArgs: '{"kind": " Map ", "mapId": ',
          }),
        ],
        allowedMapIds,
      },
    ];

    cases.forEach(({ calls, allowedMapIds: allowed }) => {
      const parsed = parseOpenRouterResponse({
        message: { tool_calls: calls },
        attemptText: 'Added! ```sql SELECT 1 FROM "t0"```',
        lastUserPrompt: "add map",
        priorClarifications: 0,
        columns: [],
        datasets: [{ id: CHOLERA_ID, name: "Cholera cases" }],
        allowedMapIds: allowed,
      });
      expect(parsed.dashboardBlock).toBeUndefined();
      expect(parsed.generatedSql).toBeUndefined();
      expect(parsed.text).toBe("");
      expect(parsed.mapUnavailable).toBe(true);
    });
  });
});
