import { afterEach, describe, expect, it, vi } from "vitest";
import { PLUGIN_AI_TOOLS } from "$/agent/dataAgent/pluginAiTools.gen";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import {
  createEndingStreamFn,
  FIT_DECLARATION,
  HOST,
  MODEL,
  OPTIONS,
  scriptedStream,
  STOP_STREAM,
  textMessage,
  toolCallMessage,
  toolResultText,
} from "@/lib/agent/dataAgent/createDataAgent/__tests__/createDataAgent.fixtures";
import { createDataAgent } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";
import { ExplorerPluginResultStore } from "@/lib/plugins/ExplorerPluginResultStore/ExplorerPluginResultStore";
import { runPluginAiTool as runPluginAiToolOnScreen } from "@/lib/plugins/runPluginAiTool/runPluginAiTool";
import { runFitRegression } from "../../../../../../plugins/epidemiology/src/fitRegression/runFitRegression";
import type { PluginAiToolDeclaration } from "$/agent/dataAgent/pluginAiTools.types";
import type { AvandarApi, QueryHandle } from "@avandar/plugin-sdk";
import type { StreamFn } from "@earendil-works/pi-agent-core";

type Row = Readonly<Record<string, unknown>>;

const LINE_COLUMNS = [
  { name: "x", dataType: "double" },
  { name: "y", dataType: "double" },
] as const;

const EXACT_LINE_ROWS: Row[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((x) => {
  return { x, y: 2 * x + 1 };
});

const EPIDEMIOLOGY_DECLARATION = PLUGIN_AI_TOOLS.find((declaration) => {
  return declaration.name === "fitRegression";
})!;

/** Just enough of the plugin API for `runFitRegression` to read `rows`. */
function _avandarWithRows({
  rows,
  columnNames,
}: Readonly<{
  rows: readonly Row[];
  columnNames: readonly string[];
}>): AvandarApi {
  return createPartialDoubleForTest<AvandarApi>({
    context: {
      slotId: "agent.tool",
      queryHandle: "query-handle-1" as QueryHandle,
      columns: columnNames.map((name) => {
        return { name, dataType: "double" as const };
      }),
      rowCount: rows.length,
    },
    data: {
      fetchRows: vi.fn(() => {
        return Promise.resolve({ rows, isTruncated: false });
      }),
    },
  });
}

function _createAgent(streamFn: StreamFn) {
  return createDataAgent({
    datasets: [],
    host: HOST,
    policy: { primary: { model: MODEL, thinkingLevel: "off" } },
    streamFn,
    today: "2026-11-08",
  });
}

describe("createDataAgent", () => {
  it("throws the model call's error when the request fails", async () => {
    const dataAgent = _createAgent(
      createEndingStreamFn("error", "Failed to fetch"),
    );

    await expect(dataAgent.ask({ message: "How many?" })).rejects.toThrow(
      "Failed to fetch",
    );
  });

  it("throws a general error when the failure has no message", async () => {
    const dataAgent = _createAgent(createEndingStreamFn("error"));

    await expect(dataAgent.ask({ message: "How many?" })).rejects.toThrow(
      "The assistant could not answer.",
    );
  });

  it("does not treat a stopped turn as a failure", async () => {
    const dataAgent = _createAgent(
      createEndingStreamFn("aborted", "Request aborted by user"),
    );

    await expect(
      dataAgent.ask({ message: "How many?" }),
    ).resolves.toMatchObject({
      text: "",
    });
  });

  it("adds the plugin tool on ask and leaves it off the plan tool list", async () => {
    let installedTools: readonly PluginAiToolDeclaration[] = [];
    const getPluginAiTools = vi.fn(() => {
      return installedTools;
    });
    const runPluginAiTool = vi
      .fn()
      .mockResolvedValue({ text: '{"slope":2}', isError: false });
    const agent = createDataAgent({
      ...OPTIONS,
      getPluginAiTools,
      runPluginAiTool,
      streamFn: STOP_STREAM,
    });
    // Installed after the agent exists, so only an ask-time read sees it.
    installedTools = [FIT_DECLARATION];
    await agent.ask({ message: "fit it" });
    expect(getPluginAiTools).toHaveBeenCalled();
    expect(
      agent.agent.state.tools.map((tool) => {
        return tool.name;
      }),
    ).toContain("fitRegression");

    const planAgent = createDataAgent({
      ...OPTIONS,
      queryTools: "plan",
      getPluginAiTools,
      runPluginAiTool,
      streamFn: STOP_STREAM,
    });
    await planAgent.ask({ message: "fit it" });
    expect(
      planAgent.agent.state.tools.map((tool) => {
        return tool.name;
      }),
    ).not.toContain("fitRegression");
  });

  describe("with a plugin tool", () => {
    afterEach(() => {
      ExplorerPluginResultStore.clear();
    });

    it("returns the five fields and lets the model state the slope", async () => {
      ExplorerPluginResultStore.set({
        columns: LINE_COLUMNS,
        rows: EXACT_LINE_ROWS,
      });
      const dataAgent = createDataAgent({
        ...OPTIONS,
        getPluginAiTools: () => {
          return [EPIDEMIOLOGY_DECLARATION];
        },
        runPluginAiTool: (request) => {
          return runPluginAiToolOnScreen({
            ...request,
            isDataExplorer: true,
            chatResults: [],
            runQuery: vi.fn(),
            invoke: (_context, args) => {
              return runFitRegression(
                _avandarWithRows({
                  rows: EXACT_LINE_ROWS,
                  columnNames: ["x", "y"],
                }),
                {
                  xColumn: String(args.xColumn),
                  yColumn: String(args.yColumn),
                },
              );
            },
          });
        },
        streamFn: scriptedStream([
          toolCallMessage("fitRegression", { xColumn: "x", yColumn: "y" }),
          textMessage("The slope is 2."),
        ]),
      });

      const reply = await dataAgent.ask({ message: "Fit y on x." });

      expect(reply.text).toBe("The slope is 2.");
      const toolResult = dataAgent.agent.state.messages.find((message) => {
        return message.role === "toolResult";
      });
      expect(JSON.parse(toolResultText(toolResult))).toMatchObject({
        slope: expect.closeTo(2),
        intercept: expect.closeTo(1),
        rSquared: expect.closeTo(1),
        n: 10,
        isTruncated: false,
      });
    });

    it("still ends the turn when run_query returns rows", async () => {
      const showQuery = vi.fn().mockResolvedValue({
        kind: "rows",
        columns: [],
        rowCount: 1,
      });
      const streamFn = scriptedStream([
        toolCallMessage("run_query", {
          sql: "select 1",
          summary: "One row.",
        }),
        textMessage("A second model call."),
      ]);
      const dataAgent = createDataAgent({
        ...OPTIONS,
        host: {
          ...HOST,
          showQuery,
          approveValuesForModel: vi.fn().mockResolvedValue(true),
        },
        getPluginAiTools: () => {
          return [EPIDEMIOLOGY_DECLARATION];
        },
        runPluginAiTool: vi.fn(),
        streamFn: vi.fn(streamFn),
      });

      const reply = await dataAgent.ask({ message: "How many?" });

      expect(reply.text).toBe("One row.");
      expect(showQuery).toHaveBeenCalledTimes(1);
      expect(reply.modelIds).toHaveLength(1);
    });
  });
});
