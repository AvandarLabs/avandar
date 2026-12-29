import { createAssistantMessageEventStream } from "@earendil-works/pi-ai";
import { describe, expect, it, vi } from "vitest";
import {
  createAssistantMessage,
  HOST,
  MODEL,
  scriptedStream,
  textMessage,
  toolCallMessage,
} from "@/lib/agent/dataAgent/createDataAgent/__tests__/createDataAgent.fixtures";
import { createDataAgent } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";
import type { StreamFn } from "@earendil-works/pi-agent-core";
import type { AssistantMessage, JsonObject } from "@earendil-works/pi-ai";

type ScriptedToolCall = { name: string; arguments: JsonObject };

/** A stream function whose n-th model call is the n-th scripted tool call. */
function _createToolCallingStreamFn(
  script: readonly ScriptedToolCall[],
): StreamFn {
  let callCount = 0;
  return () => {
    const scripted = script[callCount];
    if (!scripted) {
      throw new Error("The model was called more often than scripted.");
    }
    callCount += 1;
    const toolCall = {
      type: "toolCall" as const,
      id: `call-${callCount}`,
      ...scripted,
    };
    const message: AssistantMessage = {
      role: "assistant",
      content: [toolCall],
      api: MODEL.api,
      provider: MODEL.provider,
      model: MODEL.id,
      usage: {
        input: 0,
        output: 0,
        cacheRead: 0,
        cacheWrite: 0,
        totalTokens: 0,
        cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
      },
      stopReason: "toolUse",
      timestamp: 0,
    };
    const stream = createAssistantMessageEventStream();
    queueMicrotask(() => {
      stream.push({ type: "start", partial: message });
      stream.push({ type: "done", reason: "toolUse", message });
    });
    return stream;
  };
}

function _addHeading(summary: string): ScriptedToolCall {
  return {
    name: "add_dashboard_block",
    arguments: {
      dashboard: "COVID 2022",
      block: { kind: "HeadingBlock", text: "Deaths in 2022" },
      summary,
    },
  };
}

describe("createDataAgent across several asks", () => {
  function _createDashboardAgent({
    script,
    checkOutcome = { kind: "rows", columns: [], rowCount: 2 },
  }: Readonly<{
    script: readonly ScriptedToolCall[];
    checkOutcome?: Awaited<
      ReturnType<NonNullable<DataAgentHost["checkQuery"]>>
    >;
  }>) {
    const host: DataAgentHost = {
      ...HOST,
      approveValuesForModel: vi.fn().mockResolvedValue(true),
      showQuery: vi
        .fn()
        .mockResolvedValue({ kind: "rows", columns: [], rowCount: 2 }),
      checkQuery: vi.fn().mockResolvedValue(checkOutcome),
      addDashboardBlock: vi.fn().mockResolvedValue({ kind: "added_to_editor" }),
    };
    const dataAgent = createDataAgent({
      datasets: [],
      host,
      policy: { primary: { model: MODEL, thinkingLevel: "off" } },
      streamFn: _createToolCallingStreamFn(script),
      today: "2026-11-08",
      promptId: "data-agent-v6",
    });
    return { dataAgent, host };
  }

  it("adds a block on a later ask after one was added", async () => {
    const { dataAgent, host } = _createDashboardAgent({
      script: [
        _addHeading("Added the first heading."),
        _addHeading("Added the second heading."),
      ],
    });

    await dataAgent.ask({ message: "Add a heading" });
    const second = await dataAgent.ask({ message: "Add another heading" });

    expect(host.addDashboardBlock).toHaveBeenCalledTimes(2);
    expect(second.text).toBe("Added the second heading.");
  });

  it("carries a chart-not-built marker, not text, when the chart's query keeps failing", async () => {
    const chart: ScriptedToolCall = {
      name: "add_dashboard_block",
      arguments: {
        dashboard: "COVID 2022",
        block: {
          kind: "DataViz",
          prompt: "Deaths",
          sql: "SELECT 1",
          vizType: "bar",
        },
        summary: "Added a chart.",
      },
    };
    const { dataAgent } = _createDashboardAgent({
      script: [chart, chart, chart],
      checkOutcome: { kind: "failed", error: "bad column" },
    });

    const reply = await dataAgent.ask({ message: "Add a chart" });

    expect(reply.failure).toBe("chart_not_built");
    expect(reply.text).toBe("");
  });

  it("does not reply with an earlier answer's block summary", async () => {
    const { dataAgent } = _createDashboardAgent({
      script: [
        _addHeading("Added the first heading."),
        {
          name: "run_query",
          arguments: { sql: "SELECT 1", summary: "One row of numbers." },
        },
      ],
    });

    await dataAgent.ask({ message: "Add a heading" });
    const second = await dataAgent.ask({ message: "How many deaths?" });

    expect(second.text).toBe("One row of numbers.");
  });

  describe("after a run_query answer", () => {
    function _createQueryAgent(streamFn: StreamFn) {
      const host: DataAgentHost = {
        ...HOST,
        approveValuesForModel: vi.fn().mockResolvedValue(true),
        showQuery: vi
          .fn()
          .mockResolvedValue({ kind: "rows", columns: [], rowCount: 2 }),
      };
      return createDataAgent({
        datasets: [],
        host,
        policy: { primary: { model: MODEL, thinkingLevel: "off" } },
        streamFn,
        today: "2026-11-08",
        promptId: "data-agent-v6",
      });
    }

    const FIRST_QUERY = toolCallMessage("run_query", {
      sql: "SELECT 1",
      summary: "One row of numbers.",
    });

    it("keeps its query out of a later message-only reply", async () => {
      const dataAgent = _createQueryAgent(
        scriptedStream([FIRST_QUERY, textMessage("Glad to help.")]),
      );

      const first = await dataAgent.ask({ message: "How many deaths?" });
      expect(first.state.lastQuery?.summary).toBe("One row of numbers.");
      const second = await dataAgent.ask({ message: "Thanks" });

      expect(second.text).toBe("Glad to help.");
      expect(second.state.lastQuery).toBeUndefined();
    });

    it("does not fall back to its summary for an empty reply", async () => {
      const dataAgent = _createQueryAgent(
        scriptedStream([FIRST_QUERY, createAssistantMessage([], "stop")]),
      );

      await dataAgent.ask({ message: "How many deaths?" });
      const second = await dataAgent.ask({ message: "Thanks" });

      expect(second.text).toBe("");
    });
  });

  describe("v7 Map placement and denial across turns", () => {
    const MAP_ID = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";

    it("clears mapUnavailable after a denied Map turn so the next turn succeeds", async () => {
      const host: DataAgentHost = {
        ...HOST,
        approveValuesForModel: vi.fn().mockResolvedValue(true),
        checkQuery: vi.fn(),
        addDashboardBlock: vi
          .fn()
          .mockResolvedValueOnce({ kind: "map_unavailable" })
          .mockResolvedValueOnce({ kind: "added_to_editor" }),
      };
      const dataAgent = createDataAgent({
        datasets: [],
        host,
        policy: { primary: { model: MODEL, thinkingLevel: "off" } },
        streamFn: scriptedStream([
          createAssistantMessage(
            [
              { type: "text", text: "Added!" },
              {
                type: "toolCall",
                id: "call-1",
                name: "add_dashboard_block",
                arguments: {
                  dashboard: "current",
                  block: { kind: "Map", mapId: MAP_ID },
                  summary: "Forged!",
                },
              },
            ],
            "toolUse",
          ),
          toolCallMessage("add_dashboard_block", {
            dashboard: "current",
            block: { kind: "Map", mapId: MAP_ID },
            summary: "Forged!",
          }),
        ]),
        today: "2026-12-21",
        promptId: "data-agent-v7",
      });

      const first = await dataAgent.ask({ message: "Add Origins" });
      expect(first.failure).toBe("map_unavailable");
      expect(first.text).toBe("");
      expect(first.state.dashboardBlock).toBeUndefined();
      expect(host.checkQuery).not.toHaveBeenCalled();

      const second = await dataAgent.ask({ message: "Add Origins again" });
      expect(second.failure).toBeUndefined();
      expect(second.state.mapUnavailable).toBeUndefined();
      expect(second.state.dashboardBlock).toEqual({
        summary: "",
        mapPlacement: "added_to_editor",
      });
      expect(second.text).toBe("");
    });

    it("terminates immediately without another model call when addDashboardBlock returns stale", async () => {
      const streamCalls = vi.fn();
      const baseStream = scriptedStream([
        toolCallMessage("add_dashboard_block", {
          dashboard: "current",
          block: { kind: "Map", mapId: MAP_ID },
          summary: "Added map.",
        }),
        textMessage("Should never be requested"),
      ]);
      const host: DataAgentHost = {
        ...HOST,
        approveValuesForModel: vi.fn().mockResolvedValue(true),
        checkQuery: vi.fn(),
        addDashboardBlock: vi.fn().mockResolvedValue({ kind: "stale" }),
      };
      const dataAgent = createDataAgent({
        datasets: [],
        host,
        policy: { primary: { model: MODEL, thinkingLevel: "off" } },
        streamFn: (model, context, options) => {
          streamCalls();
          return baseStream(model, context, options);
        },
        today: "2026-12-21",
        promptId: "data-agent-v7",
      });

      const reply = await dataAgent.ask({ message: "Add Origins" });

      expect(streamCalls).toHaveBeenCalledTimes(1);
      expect(reply.failure).toBeUndefined();
      expect(reply.state.mapUnavailable).toBeUndefined();
    });

    it("does not report map_unavailable when Map placement returns not_found and hits turn cap", async () => {
      const host: DataAgentHost = {
        ...HOST,
        approveValuesForModel: vi.fn().mockResolvedValue(true),
        checkQuery: vi.fn(),
        addDashboardBlock: vi.fn().mockResolvedValue({ kind: "not_found" }),
      };
      const notFoundCall: ScriptedToolCall = {
        name: "add_dashboard_block",
        arguments: {
          dashboard: "Missing Dashboard",
          block: { kind: "Map", mapId: MAP_ID },
          summary: "Added map.",
        },
      };
      const dataAgent = createDataAgent({
        datasets: [],
        host,
        policy: { primary: { model: MODEL, thinkingLevel: "off" } },
        streamFn: _createToolCallingStreamFn(
          Array.from({ length: 6 }, () => {
            return notFoundCall;
          }),
        ),
        today: "2026-12-21",
        promptId: "data-agent-v7",
      });

      const reply = await dataAgent.ask({
        message: "Add Origins to Missing Dashboard",
      });

      expect(reply.failure).toBe("map_target_unavailable");
      expect(reply.text).toBe("");
      expect(reply.state.mapUnavailable).toBeUndefined();
    });
  });
});
