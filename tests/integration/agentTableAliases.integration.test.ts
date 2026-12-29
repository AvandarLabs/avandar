// @vitest-environment happy-dom
/**
 * Guards the table aliases a conversation uses across the browser and the
 * agent proxy. The browser rewrites `t0` with the datasets the conversation
 * started with, so the prompt the proxy builds must give `t0` to the same
 * dataset on every turn. Runs the real turn, agent, proxy client, and the
 * proxy's prompt builder, with the model and data sources stood in.
 */
import { AgentStreamRequestBodySchema } from "@sbfn/chat/PostAgentStream/AgentStreamRequestBodySchema";
import { buildDataAgentProxyContext } from "@sbfn/chat/PostAgentStream/buildDataAgentProxyContext";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DATA_AGENT_PROMPT_ID } from "$/agent/dataAgent/dataAgentTools";
import {
  DATASET_A,
  DATASET_B,
  makeDataAgentTurn,
} from "@/components/ChatPanel/useAvandarChatRuntime/runDataAgentTurn/__tests__/runDataAgentTurn.fixtures";
import { runDataAgentTurn } from "@/components/ChatPanel/useAvandarChatRuntime/runDataAgentTurn/runDataAgentTurn";
import type { DataAgentDataset } from "$/agent/dataAgent/buildDataAgentSystemPrompt";
import type { ProxyAssistantMessageEvent } from "@sbfn/chat/PostAgentStream/agentStreamTypes";

const { getAllDatasetsMock, runQueryMock } = vi.hoisted(() => {
  return {
    getAllDatasetsMock: vi.fn(),
    runQueryMock: vi.fn().mockResolvedValue({
      numRows: 1,
      data: [{ count: 3 }],
      columns: [{ name: "count", dataType: "integer" }],
    }),
  };
});

vi.mock("$/db/supabase/AvaSupabase", () => {
  return {
    AvaSupabase: {
      db: () => {
        return {
          auth: {
            getSession: () => {
              return Promise.resolve({ data: { session: null } });
            },
          },
        };
      },
      getEdgeFunctionsURL: () => {
        return "https://example.test";
      },
    },
  };
});

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return { DatasetClient: { getAllDatasetsWithColumns: getAllDatasetsMock } };
});

vi.mock("@/lib/dataDictionaries/loadColumnCodes/loadColumnCodes", () => {
  return { loadColumnCodes: vi.fn().mockResolvedValue(new Map()) };
});

vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return { WorkspaceQuerySession: { runQuery: runQueryMock } };
});

const NO_USAGE = {
  input: 0,
  output: 0,
  cacheRead: 0,
  cacheWrite: 0,
  totalTokens: 0,
  cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
};

const MODEL_REPLY_EVENTS: readonly ProxyAssistantMessageEvent[] = [
  { type: "start" },
  { type: "text_start", contentIndex: 0 },
  { type: "text_delta", contentIndex: 0, delta: "Done." },
  { type: "text_end", contentIndex: 0 },
  {
    type: "done",
    reason: "stop",
    usage: NO_USAGE,
  },
];

function _createModelQueryEvents(
  tableAlias: string,
): readonly ProxyAssistantMessageEvent[] {
  return [
    { type: "start" },
    {
      type: "toolcall_start",
      contentIndex: 0,
      id: "count-cases",
      toolName: "run_query",
    },
    {
      type: "toolcall_end",
      contentIndex: 0,
      toolCall: {
        type: "toolCall",
        id: "count-cases",
        name: "run_query",
        arguments: {
          sql: `SELECT COUNT(*) AS count FROM ${tableAlias}`,
          summary: "Cases",
        },
      },
    },
    { type: "done", reason: "toolUse", usage: NO_USAGE },
  ];
}

/** The workspace's datasets, as both the browser and the proxy load them. */
let workspaceDatasets: readonly DataAgentDataset[] = [];
/** The system prompt the proxy built for each model request, in order. */
let systemPrompts: Array<string | undefined> = [];
/** The events the model returns for the current turn. */
let modelEvents = MODEL_REPLY_EVENTS;

/** Builds the proxy context and returns a stubbed model reply. */
async function _answerAsProxy(
  _url: string,
  request: RequestInit,
): Promise<Response> {
  const { context } = AgentStreamRequestBodySchema.parse(
    JSON.parse(String(request.body)),
  );
  const proxyContext = buildDataAgentProxyContext({
    clientMessages: context.messages,
    datasets: workspaceDatasets,
    conversationDatasetIds: context.conversationDatasetIds,
    today: "2026-12-15",
    promptId: DATA_AGENT_PROMPT_ID,
    pluginTools: [],
  });
  systemPrompts.push(proxyContext.systemPrompt);
  return new Response(
    modelEvents
      .map((event) => {
        return `data: ${JSON.stringify(event)}\n\n`;
      })
      .join(""),
  );
}

beforeEach(() => {
  systemPrompts = [];
  modelEvents = MODEL_REPLY_EVENTS;
  getAllDatasetsMock.mockImplementation(() => {
    return Promise.resolve(workspaceDatasets);
  });
  vi.stubGlobal("fetch", vi.fn(_answerAsProxy));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  window.sessionStorage.clear();
});

describe("a conversation's table aliases", () => {
  it("query the dataset the proxy names after a dataset is added between turns", async () => {
    workspaceDatasets = [DATASET_A];
    await runDataAgentTurn(
      makeDataAgentTurn("workspace-added-dataset", "How many?"),
    );
    workspaceDatasets = [DATASET_A, DATASET_B];
    modelEvents = _createModelQueryEvents("t0");

    await runDataAgentTurn(
      makeDataAgentTurn("workspace-added-dataset", [
        "How many?",
        "Done.",
        "And by state?",
      ]),
    );

    expect(systemPrompts).toHaveLength(2);
    expect(systemPrompts[0]).toContain('t0 = "cases.csv"');
    expect(systemPrompts[1]).toBe(systemPrompts[0]);
    expect(runQueryMock).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        rawSql: `SELECT COUNT(*) AS count FROM "${DATASET_A.id}"`,
      }),
    );
  });

  it("include a dataset added before a new conversation starts", async () => {
    workspaceDatasets = [DATASET_A];
    await runDataAgentTurn(
      makeDataAgentTurn("workspace-new-chat", "How many?", 0),
    );
    workspaceDatasets = [DATASET_A, DATASET_B];

    await runDataAgentTurn(
      makeDataAgentTurn("workspace-new-chat", "How many?", 1),
    );

    expect(systemPrompts[1]).toContain('t0 = "deaths.csv"');
    expect(systemPrompts[1]).toContain('t1 = "cases.csv"');
  });

  it("query the dataset the proxy names when a dataset repeats across pages", async () => {
    workspaceDatasets = [DATASET_B, DATASET_A];
    getAllDatasetsMock.mockResolvedValueOnce([DATASET_B, DATASET_B, DATASET_A]);
    modelEvents = _createModelQueryEvents("t1");

    await runDataAgentTurn(
      makeDataAgentTurn("workspace-repeated-dataset", "How many cases?"),
    );

    expect(systemPrompts[0]).toContain('t1 = "cases.csv"');
    expect(runQueryMock).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        rawSql: `SELECT COUNT(*) AS count FROM "${DATASET_A.id}"`,
      }),
    );
  });
});
