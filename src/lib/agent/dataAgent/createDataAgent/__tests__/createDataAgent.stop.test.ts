import { describe, expect, it, vi } from "vitest";
import { createDataAgent } from "../createDataAgent";
import {
  HOST,
  OPTIONS,
  scriptedStream,
  textMessage,
  toolCallMessage,
} from "./createDataAgent.fixtures";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";
import type { JsonObject } from "@earendil-works/pi-ai";

const RUN_QUERY_ARGS = {
  sql: `SELECT * FROM "t0" WHERE "state" = 'Ohio'`,
  summary: "Deaths in Ohio.",
};

/** The calls that reach each consent prompt, by the tool that asks. */
const CONSENT_TOOL_CALLS: Array<[string, JsonObject]> = [
  ["run_query", RUN_QUERY_ARGS],
  [
    "lookup_values",
    {
      table: "t0",
      column: "state",
      values: [{ named: "Ohio", forms: [] }],
      question: "Which state?",
    },
  ],
  [
    "add_dashboard_block",
    {
      dashboard: "current",
      summary: "Added.",
      block: {
        kind: "DataViz",
        prompt: "Deaths",
        sql: RUN_QUERY_ARGS.sql,
        vizType: "table",
      },
    },
  ],
];

function _waitForever(): Promise<never> {
  return new Promise(() => {});
}

function _createStoppableAgent(
  options: Readonly<{
    toolCall: readonly [string, JsonObject];
    host: Partial<DataAgentHost>;
  }>,
) {
  const { toolCall, host } = options;
  const streamFn = vi.fn(
    scriptedStream([
      toolCallMessage(toolCall[0], toolCall[1]),
      textMessage("Carried on after the stop."),
    ]),
  );
  const dataAgent = createDataAgent({
    ...OPTIONS,
    datasets: [
      {
        id: "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa",
        name: "deaths.csv",
        columns: [{ name: "state", dataType: "varchar" }],
      },
    ],
    host: { ...HOST, ...host },
    streamFn,
  });
  return { dataAgent, streamFn };
}

describe("stopping a data agent run", () => {
  it("does not start a hosted ask with an already aborted signal", async () => {
    const { dataAgent, streamFn } = _createStoppableAgent({
      toolCall: ["run_query", RUN_QUERY_ARGS],
      host: {},
    });
    await expect(
      dataAgent.ask({ message: "Deaths?", signal: AbortSignal.abort() }),
    ).rejects.toMatchObject({
      name: "AbortError",
    });
    expect(streamFn).not.toHaveBeenCalled();
  });

  it("ends a directly signalled ask while its query is running", async () => {
    const showQuery = vi.fn<DataAgentHost["showQuery"]>(_waitForever);
    const { dataAgent, streamFn } = _createStoppableAgent({
      toolCall: ["run_query", RUN_QUERY_ARGS],
      host: {
        showQuery,
        approveValuesForModel: vi.fn().mockResolvedValue(true),
      },
    });
    const controller = new AbortController();
    const ask = dataAgent.ask({
      message: "Deaths?",
      signal: controller.signal,
    });
    let isSettled = false;
    void ask.then(() => {
      isSettled = true;
    });
    await vi.waitFor(() => {
      return expect(showQuery).toHaveBeenCalled();
    });
    controller.abort();
    try {
      await vi.waitFor(() => {
        return expect(showQuery.mock.calls[0]![0].signal?.aborted).toBe(true);
      });
      await vi.waitFor(() => {
        return expect(isSettled).toBe(true);
      });
    } finally {
      dataAgent.agent.abort();
      await ask;
    }
    expect(streamFn).toHaveBeenCalledTimes(1);
  });

  it("ends the run while its query is still running", async () => {
    const showQuery = vi.fn<DataAgentHost["showQuery"]>(_waitForever);
    const { dataAgent, streamFn } = _createStoppableAgent({
      toolCall: ["run_query", RUN_QUERY_ARGS],
      host: {
        approveValuesForModel: vi.fn().mockResolvedValue(true),
        showQuery,
      },
    });
    const ask = dataAgent.ask({ message: "Deaths in Ohio?" });
    await vi.waitFor(() => {
      expect(showQuery).toHaveBeenCalled();
    });

    dataAgent.agent.abort();
    await ask;

    expect(showQuery.mock.calls[0]![0].signal?.aborted).toBe(true);
    expect(streamFn).toHaveBeenCalledTimes(1);
  });

  it.each(CONSENT_TOOL_CALLS)(
    "ends the run while %s waits for consent",
    async (toolName, args) => {
      const approveValuesForModel =
        vi.fn<DataAgentHost["approveValuesForModel"]>(_waitForever);
      const showQuery = vi.fn();
      const checkQuery = vi.fn();
      const { dataAgent, streamFn } = _createStoppableAgent({
        toolCall: [toolName, args],
        host: {
          approveValuesForModel,
          showQuery,
          checkQuery,
          addDashboardBlock: vi.fn(),
          readColumnValues: vi.fn().mockResolvedValue(["Ohio"]),
        },
      });
      const ask = dataAgent.ask({ message: "Deaths in Ohio?" });
      await vi.waitFor(() => {
        expect(approveValuesForModel).toHaveBeenCalled();
      });

      dataAgent.agent.abort();
      await ask;

      expect(approveValuesForModel.mock.calls[0]![0].signal?.aborted).toBe(
        true,
      );
      expect(showQuery).not.toHaveBeenCalled();
      expect(checkQuery).not.toHaveBeenCalled();
      expect(streamFn).toHaveBeenCalledTimes(1);
    },
  );

  it("answers the next message after a stopped run", async () => {
    const showQuery = vi.fn<DataAgentHost["showQuery"]>(_waitForever);
    const { dataAgent } = _createStoppableAgent({
      toolCall: ["run_query", RUN_QUERY_ARGS],
      host: {
        approveValuesForModel: vi.fn().mockResolvedValue(true),
        showQuery,
      },
    });
    const stoppedAsk = dataAgent.ask({ message: "Deaths in Ohio?" });
    await vi.waitFor(() => {
      expect(showQuery).toHaveBeenCalled();
    });
    dataAgent.agent.abort();
    await stoppedAsk;

    const reply = await dataAgent.ask({ message: "Never mind. Hello?" });

    expect(reply.text).toBe("Carried on after the stop.");
  });
});
