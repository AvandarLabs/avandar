/** Tests Map terminal outcomes, beforeToolCall batch stops, and run resets. */
import { describe, expect, it, vi } from "vitest";
import { createDataAgent } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";
import {
  getDataAgentReplyFailure,
  getDataAgentReplyText,
} from "@/lib/agent/dataAgent/createDataAgent/dataAgentReplyHelpers";
import { createDataAgentRunState } from "@/lib/agent/dataAgent/DataAgentRunState";
import {
  HOST,
  MODEL,
  scriptedStream,
  textMessage,
  toolCallMessage,
} from "@/lib/agent/dataAgent/createDataAgent/__tests__/createDataAgent.fixtures";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";
import type { AssistantMessage } from "@earendil-works/pi-ai";

const MAP_ID = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
const VALID_LOOKUP_ARGS = {
  table: "t0",
  column: "state",
  values: [{ named: "CA", forms: ["California", "CA"] }],
  question: "Which state do you mean?",
};
const VALID_RUN_QUERY_ARGS = {
  sql: 'SELECT COUNT(*) AS total FROM "t0"',
  summary: "Total rows.",
};

function _batchMessage(options: {
  text?: string;
  calls: ReadonlyArray<{
    id: string;
    name: string;
    arguments: Record<string, unknown>;
  }>;
}): AssistantMessage {
  return {
    role: "assistant",
    content: [
      ...(options.text ? [{ type: "text" as const, text: options.text }] : []),
      ...options.calls.map((call) => {
        return { type: "toolCall" as const, ...call };
      }),
    ],
    api: MODEL.api,
    provider: MODEL.provider,
    model: MODEL.id,
    usage: {
      input: 1,
      output: 1,
      cacheRead: 0,
      cacheWrite: 0,
      totalTokens: 2,
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
    },
    stopReason: "toolUse",
    timestamp: 1,
  };
}

function _makeAgentWithScript(options: {
  messages: AssistantMessage[];
  host: DataAgentHost;
}) {
  const streamCalls = vi.fn();
  const baseStream = scriptedStream(options.messages);
  const dataAgent = createDataAgent({
    datasets: [
      {
        id: "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb",
        name: "Requests",
        columns: [{ name: "state", dataType: "varchar" }],
      },
    ],
    host: options.host,
    policy: { primary: { model: MODEL, thinkingLevel: "off" } },
    streamFn: (model, context, streamOptions) => {
      streamCalls();
      return baseStream(model, context, streamOptions);
    },
    today: "2026-12-21",
    promptId: "data-agent-v7",
  });
  return { dataAgent, streamCalls };
}

describe("dataAgent Map terminal outcomes and beforeToolCall batch stops", () => {
  it("suppresses pre-tool prose and maps no_current, not_found, unavailable, and network_error at turn end", () => {
    const cases: Array<
      [
        string,
        boolean,
        "map_no_current" | "map_target_unavailable" | "map_network_error",
      ]
    > = [
      ["no_current", false, "map_no_current"],
      ["not_found", false, "map_target_unavailable"],
      ["unavailable", false, "map_target_unavailable"],
      ["network_error", true, "map_network_error"],
    ];

    cases.forEach(([outcome, isError, expectedFailure]) => {
      [undefined, "Added!"].forEach((narration) => {
        const state = createDataAgentRunState();
        const messages = [
          _batchMessage({
            text: narration,
            calls: [
              {
                id: "call-map-1",
                name: "add_dashboard_block",
                arguments: {
                  dashboard: "current",
                  block: { kind: "Map", mapId: MAP_ID },
                  summary: "Added map.",
                },
              },
            ],
          }),
          {
            role: "toolResult",
            toolCallId: "call-map-1",
            toolName: "add_dashboard_block",
            content: [{ type: "text", text: outcome }],
            details: { outcome },
            isError,
            timestamp: 2,
          },
        ] as Parameters<typeof getDataAgentReplyText>[0];

        expect(getDataAgentReplyText(messages, state)).toBe("");
        expect(getDataAgentReplyFailure(messages, state)).toBe(expectedFailure);
      });
    });
  });

  it("blocks trailing run_query and lookup_values via beforeToolCall when Map-first returns stale, and resets on next ask", async () => {
    const showQuery = vi.fn();
    const readColumnValues = vi.fn().mockResolvedValue(["California"]);
    const approveValuesForModel = vi.fn().mockResolvedValue(true);
    const checkQuery = vi.fn();
    const addDashboardBlock = vi
      .fn()
      .mockResolvedValueOnce({ kind: "stale" })
      .mockResolvedValueOnce({ kind: "added_to_editor" });

    const { dataAgent, streamCalls } = _makeAgentWithScript({
      messages: [
        _batchMessage({
          text: "Added!",
          calls: [
            {
              id: "c-map",
              name: "add_dashboard_block",
              arguments: {
                dashboard: "Budget",
                block: { kind: "Map", mapId: MAP_ID },
                summary: "Added map.",
              },
            },
            {
              id: "c-query",
              name: "run_query",
              arguments: VALID_RUN_QUERY_ARGS,
            },
            {
              id: "c-lookup",
              name: "lookup_values",
              arguments: VALID_LOOKUP_ARGS,
            },
          ],
        }),
        toolCallMessage("add_dashboard_block", {
          dashboard: "current",
          block: { kind: "Map", mapId: MAP_ID },
          summary: "Added map.",
        }),
        textMessage("Should not be called"),
      ],
      host: {
        ...HOST,
        showQuery,
        readColumnValues,
        approveValuesForModel,
        checkQuery,
        addDashboardBlock,
      },
    });

    const staleReply = await dataAgent.ask("Add Origins to Budget");
    expect(streamCalls).toHaveBeenCalledTimes(1);
    expect(addDashboardBlock).toHaveBeenCalledTimes(1);
    expect(showQuery).not.toHaveBeenCalled();
    expect(readColumnValues).not.toHaveBeenCalled();
    expect(approveValuesForModel).not.toHaveBeenCalled();
    expect(staleReply.text).toBe("");
    expect(staleReply.failure).toBeUndefined();

    const nextReply = await dataAgent.ask("Add Origins again");
    expect(streamCalls).toHaveBeenCalledTimes(2);
    expect(nextReply.failure).toBeUndefined();
    expect(nextReply.state.dashboardBlock).toEqual({
      summary: "",
      mapPlacement: "added_to_editor",
    });
  });

  it("blocks trailing HeadingBlock and DataViz after Map network_error with zero SQL, consent, or host calls", async () => {
    const approveValuesForModel = vi.fn().mockResolvedValue(true);
    const checkQuery = vi.fn();
    const addDashboardBlock = vi
      .fn()
      .mockResolvedValueOnce({ kind: "network_error" })
      .mockResolvedValueOnce({ kind: "added_to_editor" });

    const { dataAgent, streamCalls } = _makeAgentWithScript({
      messages: [
        _batchMessage({
          text: "Added!",
          calls: [
            {
              id: "c-map",
              name: "add_dashboard_block",
              arguments: {
                dashboard: "current",
                block: { kind: "Map", mapId: MAP_ID },
                summary: "Added map.",
              },
            },
            {
              id: "c-heading",
              name: "add_dashboard_block",
              arguments: {
                dashboard: "current",
                block: { kind: "HeadingBlock", text: "Summary" },
                summary: "Added heading.",
              },
            },
            {
              id: "c-chart",
              name: "add_dashboard_block",
              arguments: {
                dashboard: "current",
                block: {
                  kind: "DataViz",
                  prompt: "Cases",
                  sql: 'SELECT COUNT(*) FROM "t0"',
                  vizType: "bar",
                },
                summary: "Added chart.",
              },
            },
          ],
        }),
        toolCallMessage("add_dashboard_block", {
          dashboard: "current",
          block: { kind: "Map", mapId: MAP_ID },
          summary: "Added map.",
        }),
      ],
      host: {
        ...HOST,
        approveValuesForModel,
        checkQuery,
        addDashboardBlock,
      },
    });

    const failedReply = await dataAgent.ask("Add Origins");
    expect(streamCalls).toHaveBeenCalledTimes(1);
    expect(addDashboardBlock).toHaveBeenCalledTimes(1);
    expect(checkQuery).not.toHaveBeenCalled();
    expect(approveValuesForModel).not.toHaveBeenCalled();
    expect(failedReply.text).toBe("");
    expect(failedReply.failure).toBe("map_network_error");
    expect(failedReply.state.dashboardBlock).toBeUndefined();

    const retriedReply = await dataAgent.ask("Retry Origins");
    expect(streamCalls).toHaveBeenCalledTimes(2);
    expect(retriedReply.failure).toBeUndefined();
    expect(retriedReply.state.dashboardBlock).toEqual({
      summary: "",
      mapPlacement: "added_to_editor",
    });
  });

  it("blocks trailing run_query after successful Map placement and preserves the first Map outcome", async () => {
    const showQuery = vi.fn();
    const addDashboardBlock = vi
      .fn()
      .mockResolvedValueOnce({ kind: "added_to_editor" });

    const { dataAgent, streamCalls } = _makeAgentWithScript({
      messages: [
        _batchMessage({
          text: "Added!",
          calls: [
            {
              id: "c-map",
              name: "add_dashboard_block",
              arguments: {
                dashboard: "current",
                block: { kind: "Map", mapId: MAP_ID },
                summary: "Added map.",
              },
            },
            {
              id: "c-query",
              name: "run_query",
              arguments: VALID_RUN_QUERY_ARGS,
            },
          ],
        }),
        textMessage("Should not be called"),
      ],
      host: {
        ...HOST,
        showQuery,
        approveValuesForModel: vi.fn().mockResolvedValue(true),
        checkQuery: vi.fn(),
        addDashboardBlock,
      },
    });

    const reply = await dataAgent.ask("Add Origins");
    expect(streamCalls).toHaveBeenCalledTimes(1);
    expect(showQuery).not.toHaveBeenCalled();
    expect(reply.failure).toBeUndefined();
    expect(reply.text).toBe("");
    expect(reply.state.dashboardBlock).toEqual({
      summary: "",
      mapPlacement: "added_to_editor",
    });
  });

  it("ends a schema-valid lookup-then-stale-Map batch without another model call", async () => {
    const readColumnValues = vi.fn().mockResolvedValue(["California"]);
    const addDashboardBlock = vi.fn().mockResolvedValueOnce({ kind: "stale" });

    const { dataAgent, streamCalls } = _makeAgentWithScript({
      messages: [
        _batchMessage({
          text: "Added!",
          calls: [
            {
              id: "c-lookup",
              name: "lookup_values",
              arguments: VALID_LOOKUP_ARGS,
            },
            {
              id: "c-map",
              name: "add_dashboard_block",
              arguments: {
                dashboard: "current",
                block: { kind: "Map", mapId: MAP_ID },
                summary: "Added map.",
              },
            },
          ],
        }),
        textMessage("Should not be called"),
      ],
      host: {
        ...HOST,
        readColumnValues,
        approveValuesForModel: vi.fn().mockResolvedValue(true),
        checkQuery: vi.fn(),
        addDashboardBlock,
      },
    });

    const reply = await dataAgent.ask("Add Origins");
    expect(streamCalls).toHaveBeenCalledTimes(1);
    expect(readColumnValues).toHaveBeenCalledTimes(1);
    expect(reply.text).toBe("");
    expect(reply.failure).toBeUndefined();
  });
});
