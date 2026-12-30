import { Model } from "@avandar/models";
/**
 * End-to-end turn tests for hosted chat map discovery and response rejection:
 * mocks only `sendOpenRouterRequest` so prompt building, tool schemas,
 * escalation, and response parsing run together.
 */
import { OpenRouterUsage } from "@sbfn/chat/PostChatMessages/openRouter/OpenRouterUsage.ts";
import { runChatTurn } from "@sbfn/chat/PostChatMessages/runChatTurn/runChatTurn.ts";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DashboardMaps } from "$/agent/dashboardMaps/DashboardMaps/DashboardMaps.ts";
import type { DashboardMapContext } from "$/agent/dashboardMaps/DashboardMaps/DashboardMaps.ts";
import type { ChatClientMessage } from "$/models/chat/ChatClientMessage/ChatClientMessage.ts";
import type { WorkspaceChatSchema } from "@sbfn/chat/PostChatMessages/schema/fetchWorkspaceSchema.ts";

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

type ToolCallStub = { function: { name: string; arguments: string } };

type OpenRouterMockResult = {
  message: {
    content: string;
    tool_calls?: ToolCallStub[];
  };
  text: string;
  usage: typeof OpenRouterUsage.empty;
};

const { sendOpenRouterRequestMock } = vi.hoisted(() => {
  return {
    sendOpenRouterRequestMock: vi.fn<
      (options: {
        requestBody: {
          messages: Array<{ role: string; content: string }>;
          tools?: CapturedTool[];
        };
      }) => Promise<OpenRouterMockResult>
    >(),
  };
});

vi.mock(
  "@sbfn/chat/PostChatMessages/openRouter/sendOpenRouterRequest.ts",
  () => {
    return { sendOpenRouterRequest: sendOpenRouterRequestMock };
  },
);

const REQUESTS_DATASET_ID = "11111111-1111-4111-8111-111111111111";
const ORIGINS_MAP_ID = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
const PRIVATE_MAP_ID = "cccccccc-3333-4333-8333-cccccccccccc";
const EXPECTED_HREF = DashboardMaps.makeHrefFromWorkspaceAndDataset({
  workspaceSlug: "acme",
  datasetId: REQUESTS_DATASET_ID,
})!;

const BASE_SCHEMA: WorkspaceChatSchema = {
  datasets: [{ id: REQUESTS_DATASET_ID, name: "Requests" }],
  columns: [
    {
      id: "col-1",
      dataset_id: REQUESTS_DATASET_ID,
      name: "request_id",
      data_type: "bigint",
    },
    {
      id: "col-2",
      dataset_id: REQUESTS_DATASET_ID,
      name: "address",
      data_type: "varchar",
    },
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

function _getCapturedRequest(callIndex = 0) {
  const body =
    sendOpenRouterRequestMock.mock.calls[callIndex]?.[0]?.requestBody;
  return {
    system: body?.messages[0]?.content ?? "",
    messages: body?.messages ?? [],
    tools: body?.tools ?? [],
  };
}

beforeEach(() => {
  sendOpenRouterRequestMock.mockReset();
});

describe("runChatTurn hosted dashboard map retries", () => {
  it("accepts a valid Map after an empty first attempt", async () => {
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
  });

  it("marks an unlisted Map unavailable after an empty first attempt", async () => {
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

  it("includes compact numeric and text column types on map-capable turns", async () => {
    const makeSchema = (dataType: string): WorkspaceChatSchema => {
      return {
        ...BASE_SCHEMA,
        columns: [
          {
            id: "c1",
            dataset_id: REQUESTS_DATASET_ID,
            name: "pickup_lat",
            data_type: dataType,
          },
          {
            id: "c2",
            dataset_id: REQUESTS_DATASET_ID,
            name: "pickup_lon",
            data_type: dataType,
          },
        ],
      };
    };
    sendOpenRouterRequestMock.mockResolvedValue(_mockResponse({ text: "Ok." }));

    await _runTurn({
      schema: makeSchema("double"),
      dashboardMaps: AVAILABLE_MAPS,
    });
    await _runTurn({
      schema: makeSchema("varchar"),
      dashboardMaps: AVAILABLE_MAPS,
    });

    const numericPrompt = _getCapturedRequest(0).system;
    const textPrompt = _getCapturedRequest(1).system;
    expect(numericPrompt).toContain("pickup_lat: number, pickup_lon: number");
    expect(textPrompt).toContain("pickup_lat: text, pickup_lon: text");
  });

  it("keeps legacy schema free of compact column types when maps are omitted", async () => {
    sendOpenRouterRequestMock.mockResolvedValue(_mockResponse({ text: "Ok." }));
    await _runTurn({
      schema: {
        ...BASE_SCHEMA,
        columns: [
          {
            id: "c1",
            dataset_id: REQUESTS_DATASET_ID,
            name: "pickup_lat",
            data_type: "double",
          },
          {
            id: "c2",
            dataset_id: REQUESTS_DATASET_ID,
            name: "pickup_lon",
            data_type: "double",
          },
        ],
      },
    });

    const legacyPrompt = _getCapturedRequest(0).system;
    expect(legacyPrompt).toContain("- t0: Requests (pickup_lat, pickup_lon)");
    expect(legacyPrompt).not.toContain("pickup_lat: number");
  });

  it("degrades oversized map catalogs to unavailable in the prompt and empties the server allowlist", async () => {
    const oversizedMaps: DashboardMapContext = {
      status: "available",
      maps: Array.from({ length: 250 }, (_, index) => {
        return {
          id:
            index === 0
              ? ORIGINS_MAP_ID
              : `aaaaaaaa-1111-4111-8111-${String(index).padStart(12, "0")}`,
          name: `Map ${"<".repeat(40)} ${index}`,
          datasetIds: [REQUESTS_DATASET_ID],
        };
      }),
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
