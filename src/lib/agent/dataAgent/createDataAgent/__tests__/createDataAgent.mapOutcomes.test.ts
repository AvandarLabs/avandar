/** Tests Map terminal outcomes, mixed stale batches, and per-run resets. */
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

function _assistantWithMapCall(options: {
  text?: string;
  dashboard?: string;
}): AssistantMessage {
  return {
    role: "assistant",
    content: [
      ...(options.text ? [{ type: "text" as const, text: options.text }] : []),
      {
        type: "toolCall" as const,
        id: "call-map-1",
        name: "add_dashboard_block",
        arguments: {
          dashboard: options.dashboard ?? "current",
          block: { kind: "Map", mapId: MAP_ID },
          summary: "Added map.",
        },
      },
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

function _mixedBatchMessage(): AssistantMessage {
  return {
    role: "assistant",
    content: [
      { type: "text", text: "Added!" },
      {
        type: "toolCall",
        id: "call-lookup-1",
        name: "lookup_values",
        arguments: {
          table: "t0",
          column: "state",
          search: "CA",
        },
      },
      {
        type: "toolCall",
        id: "call-map-1",
        name: "add_dashboard_block",
        arguments: {
          dashboard: "current",
          block: { kind: "Map", mapId: MAP_ID },
          summary: "Added map.",
        },
      },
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

describe("dataAgent Map terminal outcomes and mixed stale batches", () => {
  it("suppresses pre-tool prose and maps no_current, not_found, unavailable, and network_error at turn end", () => {
    const cases: Array<
      [string, boolean, "map_no_current" | "map_target_unavailable" | "map_network_error"]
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
          _assistantWithMapCall({ text: narration }),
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

  it("ends a mixed tool batch immediately without another model call when Map placement is stale, and resets flags on the next ask", async () => {
    const streamCalls = vi.fn();
    const baseStream = scriptedStream([
      _mixedBatchMessage(),
      toolCallMessage("add_dashboard_block", {
        dashboard: "current",
        block: { kind: "Map", mapId: MAP_ID },
        summary: "Added map.",
      }),
      textMessage("Should not be called"),
    ]);
    const addDashboardBlock = vi
      .fn()
      .mockResolvedValueOnce({ kind: "stale" })
      .mockResolvedValueOnce({ kind: "added_to_editor" });
    const host: DataAgentHost = {
      ...HOST,
      readColumnValues: vi.fn().mockResolvedValue(["California"]),
      approveValuesForModel: vi.fn().mockResolvedValue(true),
      checkQuery: vi.fn(),
      addDashboardBlock,
    };
    const dataAgent = createDataAgent({
      datasets: [
        {
          id: "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb",
          name: "Requests",
          columns: [{ name: "state", dataType: "varchar" }],
        },
      ],
      host,
      policy: { primary: { model: MODEL, thinkingLevel: "off" } },
      streamFn: (model, context, options) => {
        streamCalls();
        return baseStream(model, context, options);
      },
      today: "2026-12-21",
      promptId: "data-agent-v7",
    });

    const staleReply = await dataAgent.ask("Add Origins");
    expect(streamCalls).toHaveBeenCalledTimes(1);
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
});
