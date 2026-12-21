/**
 * End-to-end turn tests for hosted chat map discovery and response rejection:
 * mocks only `sendOpenRouterRequest` so prompt building, tool schemas,
 * escalation, and response parsing run together.
 */
import { Model } from "@avandar/models";
import { OpenRouterUsage } from "@sbfn/chat/PostChatMessages/openRouter/OpenRouterUsage.ts";
import { runChatTurn } from "@sbfn/chat/PostChatMessages/runChatTurn/runChatTurn.ts";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DashboardMaps } from "$/agent/dashboardMaps/DashboardMaps/DashboardMaps.ts";
import type { DashboardMapContext } from "$/agent/dashboardMaps/DashboardMaps/DashboardMaps.ts";
import type { ChatClientMessage } from "$/models/chat/ChatClientMessage/ChatClientMessage.ts";
import type { WorkspaceChatSchema } from "@sbfn/chat/PostChatMessages/schema/fetchWorkspaceSchema.ts";

const { sendOpenRouterRequestMock } = vi.hoisted(() => {
  return { sendOpenRouterRequestMock: vi.fn() };
});

vi.mock(
  "@sbfn/chat/PostChatMessages/openRouter/sendOpenRouterRequest.ts",
  () => {
    return { sendOpenRouterRequest: sendOpenRouterRequestMock };
  },
);

const REQUESTS_DATASET_ID = "11111111-1111-4111-8111-111111111111";
const ORIGINS_MAP_ID = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
const SECOND_MAP_ID = "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb";
const PRIVATE_MAP_ID = "cccccccc-3333-4333-8333-cccccccccccc";
const EXPECTED_HREF = DashboardMaps.href({
  workspaceSlug: "acme",
  datasetId: REQUESTS_DATASET_ID,
})!;

const BASE_SCHEMA: WorkspaceChatSchema = {
  datasets: [{ id: REQUESTS_DATASET_ID, name: "Requests" }],
  columns: [
    { id: "col-1", dataset_id: REQUESTS_DATASET_ID, name: "request_id", data_type: "bigint" },
    { id: "col-2", dataset_id: REQUESTS_DATASET_ID, name: "address", data_type: "varchar" },
  ],
  concepts: [],
  conceptAttributes: [],
  conceptStatuses: [],
};

const AVAILABLE_MAPS: DashboardMapContext = {
  status: "available",
  maps: [
    { id: ORIGINS_MAP_ID, name: "Origins", datasetIds: [REQUESTS_DATASET_ID] },
  ],
  links: [{ datasetId: REQUESTS_DATASET_ID, href: EXPECTED_HREF }],
};

type ToolCallStub = { function: { name: string; arguments: string } };

function _mapCall(mapId?: string): ToolCallStub {
  return {
    function: {
      name: "addDashboardBlock",
      arguments: JSON.stringify(
        mapId === undefined ? { kind: "Map" } : { kind: "Map", mapId },
      ),
    },
  };
}

function _sqlCall(sql: string): ToolCallStub {
  return {
    function: { name: "generateSql", arguments: JSON.stringify({ sql }) },
  };
}

function _mockResponse(options: { text?: string; toolCalls?: ToolCallStub[] }) {
  return {
    message: {
      content: options.text ?? "",
      ...(options.toolCalls ? { tool_calls: options.toolCalls } : {}),
    },
    text: options.text ?? "",
    usage: OpenRouterUsage.empty,
  };
}

function _runTurn(options: {
  messages?: readonly ChatClientMessage.T[];
  dashboardMaps?: DashboardMapContext;
  schema?: WorkspaceChatSchema;
}) {
  return runChatTurn({
    messages: options.messages ?? [
      Model.make("ChatClientMessage", {
        role: "user",
        content: "¿Cuántas solicitudes hubo?",
      }),
      Model.make("ChatClientMessage", {
        role: "assistant",
        content: "Hubo 120 solicitudes en Requests.",
      }),
      Model.make("ChatClientMessage", {
        role: "user",
        content: "¿Y un mapa de dónde vienen las solicitudes?",
      }),
    ],
    context: Model.make("ChatPageContext", {
      app: "dashboards",
      dashboardId: "dash-1",
    }),
    model: "test-model",
    retryContext: undefined,
    schema: options.schema ?? BASE_SCHEMA,
    apiKey: "test-key",
    referer: "https://example.test",
    ...(options.dashboardMaps ? { dashboardMaps: options.dashboardMaps } : {}),
  });
}

type CapturedTool = {
  function: {
    name: string;
    parameters: {
      properties: {
        kind?: { enum?: string[] };
        mapId?: { type?: string; format?: string };
      };
    };
  };
};

function _getCapturedRequest(callIndex = 0) {
  const body = sendOpenRouterRequestMock.mock.calls[callIndex]?.[0]
    .requestBody as {
    messages: Array<{ role: string; content: string }>;
    tools?: CapturedTool[];
  };
  return {
    system: body.messages[0]?.content ?? "",
    messages: body.messages,
    tools: body.tools ?? [],
  };
}

beforeEach(() => {
  sendOpenRouterRequestMock.mockReset();
});

describe("runChatTurn hosted dashboard maps", () => {
  it("supplies map rules, readable catalog, and Map tool schema for capable requests", async () => {
    sendOpenRouterRequestMock.mockResolvedValueOnce(
      _mockResponse({
        text: "Tengo el mapa Origins. ¿Quieres que lo añada al tablero?",
      }),
    );

    const turn = await _runTurn({ dashboardMaps: AVAILABLE_MAPS });
    const captured = _getCapturedRequest();
    const dashboardTool = captured.tools.find((tool) => {
      return tool.function.name === "addDashboardBlock";
    });

    expect(
      captured.messages.some((message) => {
        return (
          message.role === "user" &&
          message.content.includes("¿Y un mapa de dónde vienen las solicitudes?")
        );
      }),
    ).toBe(true);
    expect(captured.system).toContain("Origins");
    expect(captured.system).toContain(EXPECTED_HREF);
    expect(captured.system).not.toContain(PRIVATE_MAP_ID);
    expect(captured.system).toMatch(/user's language/i);
    expect(captured.system).toMatch(/check .*saved maps.*before/i);
    expect(captured.system).toMatch(/duplicate/i);
    expect(captured.system).toMatch(/WKT|WKB|GeoJSON/i);
    expect(captured.system).toMatch(/boundary join/i);
    expect(captured.system).toMatch(/bulk geocoding/i);
    expect(captured.system).toMatch(/untrusted data/i);
    expect(dashboardTool?.function.parameters.properties.kind?.enum).toContain(
      "Map",
    );
    expect(dashboardTool?.function.parameters.properties.mapId).toMatchObject({
      type: "string",
      format: "uuid",
    });
    expect(turn.result.assistantText).toContain("Origins");
    expect(turn.attemptCount).toBe(1);
  });

  it("keeps legacy prompt and tool schema free of Map when dashboardMaps is omitted", async () => {
    sendOpenRouterRequestMock.mockResolvedValueOnce(
      _mockResponse({ text: "Plain reply." }),
    );

    await _runTurn({});
    const captured = _getCapturedRequest();
    const dashboardTool = captured.tools.find((tool) => {
      return tool.function.name === "addDashboardBlock";
    });

    expect(captured.system).not.toContain("SAVED MAPS DATA");
    expect(captured.system).not.toContain("<dashboard_maps>");
    expect(
      dashboardTool?.function.parameters.properties.kind?.enum,
    ).not.toContain("Map");
    expect(dashboardTool?.function.parameters.properties.mapId).toBeUndefined();
  });

  it("distinguishes unavailable map lookup from a known-empty map list", async () => {
    sendOpenRouterRequestMock.mockResolvedValue(
      _mockResponse({ text: "Reply." }),
    );

    await _runTurn({
      dashboardMaps: { status: "available", maps: [], links: [] },
    });
    await _runTurn({
      dashboardMaps: { status: "unavailable", maps: [], links: [] },
    });

    expect(_getCapturedRequest(0).system).toContain('"status":"available"');
    expect(_getCapturedRequest(0).system).toContain('"maps":[]');
    expect(_getCapturedRequest(1).system).toContain('"status":"unavailable"');
  });

  it("accepts a sole authorized Map and discards stray prose and SQL fences", async () => {
    sendOpenRouterRequestMock.mockResolvedValueOnce(
      _mockResponse({
        text: 'Added "Fake"!\n```sql\nSELECT * FROM "t0"\n```',
        toolCalls: [_mapCall(ORIGINS_MAP_ID)],
      }),
    );

    const turn = await _runTurn({
      messages: [
        Model.make("ChatClientMessage", {
          role: "user",
          content: "Sí, añádelo",
        }),
      ],
      dashboardMaps: AVAILABLE_MAPS,
    });

    expect(turn.result.dashboardBlock).toEqual({
      kind: "Map",
      mapId: ORIGINS_MAP_ID,
    });
    expect(turn.result.generatedSql).toBeUndefined();
    expect(turn.result.assistantText).not.toContain("Fake");
    expect(turn.result.mapUnavailable).toBeUndefined();
    expect(turn.attemptCount).toBe(1);
  });

  it.each([
    ["unlisted mapId", AVAILABLE_MAPS, [_mapCall(PRIVATE_MAP_ID)]],
    ["missing mapId", AVAILABLE_MAPS, [_mapCall(undefined)]],
    [
      "unavailable lookup",
      { status: "unavailable" as const, maps: [], links: [] },
      [_mapCall(ORIGINS_MAP_ID)],
    ],
    [
      "mixed SQL and Map",
      AVAILABLE_MAPS,
      [_sqlCall('SELECT 1 FROM "t0"'), _mapCall(ORIGINS_MAP_ID)],
    ],
    [
      "duplicate Map calls",
      {
        ...AVAILABLE_MAPS,
        maps: [
          ...AVAILABLE_MAPS.maps,
          {
            id: SECOND_MAP_ID,
            name: "Origins 2",
            datasetIds: [REQUESTS_DATASET_ID],
          },
        ],
      },
      [_mapCall(ORIGINS_MAP_ID), _mapCall(SECOND_MAP_ID)],
    ],
  ])(
    "rejects %s without narration, SQL extraction, or escalation",
    async (_label, dashboardMaps, toolCalls) => {
      sendOpenRouterRequestMock.mockResolvedValueOnce(
        _mockResponse({
          text: 'Added! ```sql SELECT 1 FROM "t0"```',
          toolCalls,
        }),
      );

      const denied = await _runTurn({
        messages: [
          Model.make("ChatClientMessage", {
            role: "user",
            content: "Añade Origins al tablero",
          }),
        ],
        dashboardMaps,
      });

      expect(denied.result.dashboardBlock).toBeUndefined();
      expect(denied.result.generatedSql).toBeUndefined();
      expect(denied.result.assistantText).toBe("");
      expect(denied.result.mapUnavailable).toBe(true);
      expect(denied.attemptCount).toBe(1);
    },
  );

  it("handles an empty first attempt followed by a valid or denied Map call", async () => {
    const mapReply = _mockResponse({ toolCalls: [_mapCall(ORIGINS_MAP_ID)] });
    sendOpenRouterRequestMock
      .mockResolvedValueOnce(_mockResponse({ text: "" }))
      .mockResolvedValueOnce(mapReply);
    const validTurn = await _runTurn({ dashboardMaps: AVAILABLE_MAPS });
    expect(validTurn.attemptCount).toBe(2);
    expect(validTurn.result.dashboardBlock).toEqual({
      kind: "Map",
      mapId: ORIGINS_MAP_ID,
    });

    const deniedReply = _mockResponse({
      text: "Added!",
      toolCalls: [_mapCall(PRIVATE_MAP_ID)],
    });
    sendOpenRouterRequestMock
      .mockResolvedValueOnce(_mockResponse({ text: "" }))
      .mockResolvedValueOnce(deniedReply);
    const deniedTurn = await _runTurn({ dashboardMaps: AVAILABLE_MAPS });
    expect(deniedTurn.attemptCount).toBe(2);
    expect(deniedTurn.result.dashboardBlock).toBeUndefined();
    expect(deniedTurn.result.mapUnavailable).toBe(true);
  });

  it("suppresses unsolicited Map output on legacy requests with a safe fallback", async () => {
    sendOpenRouterRequestMock.mockResolvedValueOnce(
      _mockResponse({
        text: 'Added! ```sql SELECT 1 FROM "t0"```',
        toolCalls: [_mapCall(ORIGINS_MAP_ID)],
      }),
    );

    const legacy = await _runTurn({});

    expect(legacy.result.dashboardBlock).toBeUndefined();
    expect(legacy.result.generatedSql).toBeUndefined();
    expect(legacy.result.mapUnavailable).toBeUndefined();
    expect(legacy.result.assistantText).not.toContain("Added!");
    expect(legacy.result.assistantText.length).toBeGreaterThan(0);
    expect(legacy.attemptCount).toBe(1);
  });

  it("includes compact column types on map-capable turns so numeric and text coordinates are distinguishable while preserving legacy schema", async () => {
    const makeSchema = (dataType: string): WorkspaceChatSchema => {return {
      ...BASE_SCHEMA,
      columns: [
        { id: "c1", dataset_id: REQUESTS_DATASET_ID, name: "pickup_lat", data_type: dataType },
        { id: "c2", dataset_id: REQUESTS_DATASET_ID, name: "pickup_lon", data_type: dataType },
      ],
    }};
    sendOpenRouterRequestMock.mockResolvedValue(_mockResponse({ text: "Ok." }));

    await _runTurn({ schema: makeSchema("double"), dashboardMaps: AVAILABLE_MAPS });
    await _runTurn({ schema: makeSchema("varchar"), dashboardMaps: AVAILABLE_MAPS });
    await _runTurn({ schema: makeSchema("double") });

    const [numericPrompt, textPrompt, legacyPrompt] = [0, 1, 2].map((i) => {
      return _getCapturedRequest(i).system;
    });
    expect(numericPrompt).toContain("pickup_lat: number, pickup_lon: number");
    expect(textPrompt).toContain("pickup_lat: text, pickup_lon: text");
    expect(legacyPrompt).toContain("- t0: Requests (pickup_lat, pickup_lon)");
    expect(legacyPrompt).not.toContain("pickup_lat: number");
  });

  it("degrades oversized map catalogs to unavailable in the prompt and empties the server allowlist", async () => {
    const oversizedMaps: DashboardMapContext = {
      status: "available",
      maps: Array.from({ length: 250 }, (_, index) => {return {
        id:
          index === 0
            ? ORIGINS_MAP_ID
            : `aaaaaaaa-1111-4111-8111-${String(index).padStart(12, "0")}`,
        name: `Map ${"<".repeat(40)} ${index}`,
        datasetIds: [REQUESTS_DATASET_ID],
      }}),
      links: [{ datasetId: REQUESTS_DATASET_ID, href: EXPECTED_HREF }],
    };
    sendOpenRouterRequestMock.mockResolvedValueOnce(
      _mockResponse({ text: "Added!", toolCalls: [_mapCall(ORIGINS_MAP_ID)] }),
    );

    const turn = await _runTurn({ dashboardMaps: oversizedMaps });

    expect(_getCapturedRequest(0).system).toContain('"status":"unavailable"');
    expect(_getCapturedRequest(0).system).toContain('"maps":[]');
    expect(turn.result.dashboardBlock).toBeUndefined();
    expect(turn.result.mapUnavailable).toBe(true);
    expect(turn.result.assistantText).toBe("");
  });
});
