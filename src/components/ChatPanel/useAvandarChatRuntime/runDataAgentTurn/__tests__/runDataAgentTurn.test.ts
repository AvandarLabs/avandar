// @vitest-environment happy-dom
import { definePlugin } from "@avandar/plugin-sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runDataAgentTurn } from "../runDataAgentTurn";
import {
  DASHBOARD_ID,
  DATASET_A,
  DATASET_B,
  FIT_REGRESSION_DECLARATION,
  makeAgentPage,
  makeDataAgentTurn,
  PLUGIN_TOOL_CONTEXT,
} from "./runDataAgentTurn.fixtures";
import type { AgentQueryResultData } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResult";
import type { CreateDataAgentOptions } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";
import type { runPluginAiTool } from "@/lib/plugins/runPluginAiTool/runPluginAiTool";

const {
  askMock,
  createDataAgentMock,
  createAgentPageContextMock,
  getAllDatasetsMock,
  runPluginAiToolMock,
  showQueryInChatMock,
} = vi.hoisted(() => {
  return {
    askMock: vi.fn(),
    createDataAgentMock: vi.fn(),
    createAgentPageContextMock: vi.fn(),
    getAllDatasetsMock: vi.fn(),
    runPluginAiToolMock: vi.fn(),
    showQueryInChatMock: vi.fn(),
  };
});

const bundledPluginMocks = vi.hoisted(() => {
  return { definition: undefined as unknown };
});

vi.mock("@/lib/plugins/pluginIndexHelpers", () => {
  return {
    getPluginIndexEntry: (pluginId: string) => {
      if (pluginId !== "avandar.epidemiology") {
        return undefined;
      }
      return {
        id: pluginId,
        loadManifest: () => {
          return Promise.reject(new Error("Not loaded in these tests"));
        },
        loadCode: () => {
          return Promise.resolve({
            get definition() {
              return bundledPluginMocks.definition;
            },
            messages: {},
          });
        },
      };
    },
  };
});

vi.mock("@/lib/plugins/runPluginAiTool/runPluginAiTool", () => {
  return { runPluginAiTool: runPluginAiToolMock };
});

vi.mock("@/lib/agent/dataAgent/createDataAgent/createDataAgent", () => {
  return { createDataAgent: createDataAgentMock };
});

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return { DatasetClient: { getAllDatasetsWithColumns: getAllDatasetsMock } };
});

vi.mock("@/lib/dataDictionaries/loadColumnCodes/loadColumnCodes", () => {
  return { loadColumnCodes: vi.fn().mockResolvedValue(new Map()) };
});

vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/agentPageContext/agentPageNameLoader",
  () => {
    return {
      createAgentPageNameLoader: () => {
        return {
          getDashboard: vi.fn().mockResolvedValue(undefined),
          getMapName: vi.fn().mockResolvedValue(undefined),
          getCaseTypeName: vi.fn().mockResolvedValue(undefined),
        };
      },
    };
  },
);

vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/agentPageContext/createAgentPageContext",
  async (importOriginal) => {
    const original = await importOriginal<{
      createAgentPageContext: (...args: never[]) => unknown;
    }>();
    createAgentPageContextMock.mockImplementation(
      original.createAgentPageContext,
    );
    return { createAgentPageContext: createAgentPageContextMock };
  },
);

vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/showQueryInChat",
  () => {
    return { showQueryInChat: showQueryInChatMock };
  },
);

function _askedTexts(): string[] {
  return askMock.mock.calls.map(([options]) => {
    return (options as { message: string }).message;
  });
}

function _lastAgentOptions(): CreateDataAgentOptions {
  return createDataAgentMock.mock.calls.at(-1)![0];
}

async function _runPluginAiToolFromAgent(): Promise<
  Parameters<typeof runPluginAiTool>[0]
> {
  await _lastAgentOptions().runPluginAiTool!({
    declaration: FIT_REGRESSION_DECLARATION,
    args: { xColumn: "x", yColumn: "y" },
  });
  return runPluginAiToolMock.mock.calls.at(-1)![0];
}

function _showChatResultOnNextAsk(result: AgentQueryResultData): void {
  showQueryInChatMock.mockImplementationOnce(
    (options: { results: AgentQueryResultData[] }) => {
      options.results.push(result);
      return Promise.resolve({ kind: "rows", columns: [], rowCount: 1 });
    },
  );
  askMock.mockImplementationOnce(async () => {
    await _lastAgentOptions().host.showQuery({
      sql: "SELECT 1",
      summary: "Here it is.",
    });
    return { text: "Here it is." };
  });
}

beforeEach(() => {
  askMock.mockResolvedValue({ text: "Done." });
  createDataAgentMock.mockImplementation(() => {
    return { agent: { abort: vi.fn(), state: { messages: [] } }, ask: askMock };
  });
  showQueryInChatMock.mockResolvedValue({
    kind: "empty",
    columns: [],
    rowCount: 0,
  });
});

afterEach(() => {
  vi.clearAllMocks();
  window.sessionStorage.clear();
});

describe("runDataAgentTurn", () => {
  it("gives two first turns sent at once one agent and one dataset list", async () => {
    getAllDatasetsMock
      .mockResolvedValueOnce([DATASET_A])
      .mockResolvedValueOnce([DATASET_B, DATASET_A])
      .mockResolvedValueOnce([DATASET_A]);
    const page = makeAgentPage(`/acme/data-manager/${DATASET_A.id}`);

    await Promise.all([
      runDataAgentTurn(makeDataAgentTurn("workspace-at-once", "First?"), page),
      runDataAgentTurn(
        makeDataAgentTurn("workspace-at-once", ["First?", "", "Second?"]),
        page,
      ),
    ]);

    // The newer turn runs, so the agent knows the dataset as t1.
    expect(_askedTexts()).toHaveLength(1);
    expect(_askedTexts()[0]).toContain("Second?");
    await runDataAgentTurn(
      makeDataAgentTurn("workspace-at-once", [
        "First?",
        "",
        "Second?",
        "Second answer.",
        "Third?",
      ]),
      page,
    );

    expect(createDataAgentMock).toHaveBeenCalledTimes(1);
    // In the third turn's own list the dataset would be t0.
    expect(_askedTexts().join("\n")).toContain("t1");
    expect(_askedTexts().join("\n")).not.toContain("t0");
  });

  it("passes the turn's plugin tools into the agent", async () => {
    getAllDatasetsMock.mockResolvedValue([DATASET_A]);
    const getPluginAiTools = () => {
      return [];
    };
    await runDataAgentTurn({
      ...makeDataAgentTurn("workspace-1", "Fit a line."),
      getPluginAiTools,
    });
    expect(_lastAgentOptions().getPluginAiTools).toBe(getPluginAiTools);
  });

  it("lets a plugin tool read the result an earlier turn added to the chat", async () => {
    getAllDatasetsMock.mockResolvedValue([DATASET_A]);
    const chatResult = { sql: "SELECT x, y FROM t0" } as AgentQueryResultData;
    _showChatResultOnNextAsk(chatResult);
    await runDataAgentTurn(
      makeDataAgentTurn("workspace-earlier-result", "Show x and y."),
    );
    await runDataAgentTurn(
      makeDataAgentTurn("workspace-earlier-result", [
        "Show x and y.",
        "Here it is.",
        "Fit a line.",
      ]),
    );

    const request = await _runPluginAiToolFromAgent();

    expect(request.chatResults).toEqual([chatResult]);
    expect(request.isDataExplorer).toBe(false);
  });

  it("keeps an older chat result when a later turn shows none", async () => {
    getAllDatasetsMock.mockResolvedValue([DATASET_A]);
    const chatResult = { sql: "SELECT x, y FROM t0" } as AgentQueryResultData;
    _showChatResultOnNextAsk(chatResult);
    await runDataAgentTurn(
      makeDataAgentTurn("workspace-older-result", "Show x and y."),
    );
    await runDataAgentTurn(
      makeDataAgentTurn("workspace-older-result", [
        "Show x and y.",
        "Here it is.",
        "Thanks.",
      ]),
    );

    const request = await _runPluginAiToolFromAgent();

    expect(request.chatResults.at(-1)).toBe(chatResult);
  });

  it("tells the plugin runner when the turn is on the Data Explorer", async () => {
    getAllDatasetsMock.mockResolvedValue([DATASET_A]);
    createAgentPageContextMock.mockResolvedValueOnce({ app: "data-explorer" });
    await runDataAgentTurn(
      makeDataAgentTurn("workspace-explorer-tool", "Fit a line."),
      makeAgentPage("/acme/data-explorer"),
    );

    const request = await _runPluginAiToolFromAgent();

    expect(request.isDataExplorer).toBe(true);
  });

  it("calls the bundled plugin's handler with the plugin API and arguments", async () => {
    const fitRegression = vi.fn().mockResolvedValue({ slope: 2 });
    bundledPluginMocks.definition = definePlugin({
      aiTools: { fitRegression },
    });
    getAllDatasetsMock.mockResolvedValue([DATASET_A]);
    await runDataAgentTurn(
      makeDataAgentTurn("workspace-bundled-tool", "Fit a line."),
    );
    const request = await _runPluginAiToolFromAgent();

    await expect(
      request.invoke(PLUGIN_TOOL_CONTEXT, { xColumn: "x", yColumn: "y" }),
    ).resolves.toEqual({ slope: 2 });
    const [pluginApi, args] = fitRegression.mock.calls[0]!;
    expect(pluginApi.context).toBe(PLUGIN_TOOL_CONTEXT);
    expect(pluginApi.workspace.id).toBe("workspace-bundled-tool");
    expect(args).toEqual({ xColumn: "x", yColumn: "y" });
  });

  it("gives a plugin tool no way to read or bind a data slot", async () => {
    const fitRegression = vi.fn().mockResolvedValue({ slope: 2 });
    bundledPluginMocks.definition = definePlugin({
      aiTools: { fitRegression },
    });
    getAllDatasetsMock.mockResolvedValue([DATASET_A]);
    await runDataAgentTurn(
      makeDataAgentTurn("workspace-tool-no-slots", "Fit a line."),
    );
    const request = await _runPluginAiToolFromAgent();

    await request.invoke(PLUGIN_TOOL_CONTEXT, { xColumn: "x", yColumn: "y" });

    const [pluginApi] = fitRegression.mock.calls[0]!;
    expect(pluginApi.data.querySlot).toBeUndefined();
    expect(pluginApi.ui.openDataSlotBinding).toBeUndefined();
  });

  it("fails a tool whose bundled plugin has no handler for it", async () => {
    bundledPluginMocks.definition = definePlugin({});
    getAllDatasetsMock.mockResolvedValue([DATASET_A]);
    await runDataAgentTurn(
      makeDataAgentTurn("workspace-missing-handler", "Fit a line."),
    );
    const request = await _runPluginAiToolFromAgent();

    await expect(request.invoke(PLUGIN_TOOL_CONTEXT, {})).rejects.toThrow(
      'Plugin "avandar.epidemiology" has no AI tool "fitRegression"',
    );
  });

  it("fails a tool whose plugin is not bundled", async () => {
    getAllDatasetsMock.mockResolvedValue([DATASET_A]);
    await runDataAgentTurn(
      makeDataAgentTurn("workspace-unbundled-tool", "Fit a line."),
    );
    await _lastAgentOptions().runPluginAiTool!({
      declaration: { ...FIT_REGRESSION_DECLARATION, pluginId: "nobody.none" },
      args: {},
    });
    const request = runPluginAiToolMock.mock.calls.at(-1)![0];

    await expect(request.invoke(PLUGIN_TOOL_CONTEXT, {})).rejects.toThrow(
      'Plugin "nobody.none" is not bundled',
    );
  });

  it("names tables in the page block as the agent knows them", async () => {
    getAllDatasetsMock.mockResolvedValue([DATASET_A]);
    await runDataAgentTurn(
      makeDataAgentTurn("workspace-aliases", "How many?"),
      makeAgentPage("/acme/data-explorer"),
    );
    getAllDatasetsMock.mockResolvedValue([DATASET_A, DATASET_B]);

    await runDataAgentTurn(
      makeDataAgentTurn("workspace-aliases", [
        "How many?",
        "Done.",
        "And this one?",
      ]),
      makeAgentPage(`/acme/data-manager/${DATASET_A.id}`),
    );

    expect(getAllDatasetsMock).toHaveBeenCalledTimes(1);
    expect(_askedTexts()[1]).toContain(
      'Open dataset: "cases.csv" (query it as t0)',
    );
  });

  it("keeps the page and shows results in the chat when reading it fails", async () => {
    getAllDatasetsMock.mockResolvedValue([DATASET_A]);
    createAgentPageContextMock.mockRejectedValueOnce(new Error("bad editor"));

    await runDataAgentTurn(
      makeDataAgentTurn("workspace-fallback", "How many?"),
      makeAgentPage(`/acme/dashboards/edit/${DASHBOARD_ID}`),
    );
    await _lastAgentOptions().host.showQuery({ sql: "SELECT 1", summary: "s" });

    expect(_askedTexts()[0]).toContain("Page: Dashboard");
    expect(showQueryInChatMock).toHaveBeenCalled();
  });

  it("uses the v9 prompt on web", async () => {
    getAllDatasetsMock.mockResolvedValue([DATASET_A]);
    await runDataAgentTurn(makeDataAgentTurn("workspace-web-v9", "How many?"));
    expect(_lastAgentOptions().promptId).toBe("data-agent-v9");
  });

  it("uses the v8 prompt, which offers no Map, on desktop", async () => {
    getAllDatasetsMock.mockResolvedValue([DATASET_A]);
    document.documentElement.dataset.avaPlatform = "desktop";
    try {
      await runDataAgentTurn(
        makeDataAgentTurn("workspace-desktop-v8", "How many?"),
      );
      expect(_lastAgentOptions().promptId).toBe("data-agent-v8");
    } finally {
      delete document.documentElement.dataset.avaPlatform;
    }
  });
});
