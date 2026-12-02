import { definePlugin } from "@avandar/plugin-sdk";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { loadPluginVizRuntime } from "@/lib/plugins/vizs/loadPluginVizRuntime/loadPluginVizRuntime";
import {
  addBundledTestPlugin,
  addTestPluginWithBars,
  CASE_CHARTS,
  COLUMNS,
  DATA,
  makeCaseBarsFromRows,
  makeDotsConfig,
  makePluginVizConfig,
  makeSampleRows,
  MESSAGES,
} from "@/lib/plugins/vizs/PluginVizRenderer/__tests__/PluginVizRenderer.fixtures";
import { PluginVizRenderer } from "@/lib/plugins/vizs/PluginVizRenderer/PluginVizRenderer";
import { PLUGIN_VIZ_COMPONENT_ROW_LIMIT } from "@/lib/plugins/vizs/PluginVizRenderer/PluginVizRenderer.constants";
import { fireEvent, render, screen, waitFor } from "@/test-utils";
import { Logger } from "@/utils/Logger";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig";
import type {
  PluginCodeModule,
  PluginIndexEntry,
} from "@/lib/plugins/PluginIndex.types";
import type { PluginVizTransform } from "@avandar/plugin-sdk";
import type { UnknownDataFrame } from "@avandar/utils";

const mocks = vi.hoisted(() => {
  return { entries: [] as unknown[] };
});

vi.mock("@/lib/plugins/pluginIndexHelpers", () => {
  return {
    getPluginIndexEntry: (pluginId: string) => {
      return (mocks.entries as PluginIndexEntry[]).find((entry) => {
        return entry.id === pluginId;
      });
    },
  };
});
vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      throw new Error("A plugin chart must draw without a workspace.");
    },
  };
});
vi.mock("@mantine/hooks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@mantine/hooks")>();
  return {
    ...actual,
    useElementSize: () => {
      return { ref: () => {}, width: 640, height: 360 };
    },
  };
});
vi.mock("@/lib/ui/viz/BarChart/BarChart", () => {
  return {
    BarChart: (props: {
      xAxisKey?: string;
      series?: ReadonlyArray<{ key: string }>;
      data: UnknownDataFrame;
    }) => {
      return (
        <div
          data-testid="bar-chart"
          data-x={props.xAxisKey}
          data-y={props.series?.[0]?.key}
          data-row-count={props.data.length}
          data-x-values={props.data
            .map((row) => {
              return String(row[props.xAxisKey ?? ""]);
            })
            .join(",")}
        />
      );
    },
  };
});

let queryClient: QueryClient;

function _addBundledPlugin(
  options: {
    definition?: unknown;
    loadCode?: () => Promise<PluginCodeModule>;
  } = {},
): string {
  return addBundledTestPlugin(mocks.entries, options);
}

function _addPluginWithBars(transform: PluginVizTransform): string {
  return addTestPluginWithBars(mocks.entries, transform);
}

type ChartOptions = {
  vizConfig: AvaVizConfig.Plugin;
  columns?: readonly QueryResult.ColumnWithId[];
  data?: UnknownDataFrame;
  isTruncated?: boolean;
};

function _renderChart(options: ChartOptions): ReturnType<typeof render> {
  return render(
    <QueryClientProvider client={queryClient}>
      <PluginVizRenderer
        columns={options.columns ?? COLUMNS}
        data={options.data ?? DATA}
        vizConfig={options.vizConfig}
        isTruncated={options.isTruncated}
      />
    </QueryClientProvider>,
  );
}

async function _renderChartWithoutColumns(pluginId: string): Promise<void> {
  _renderChart({
    vizConfig: makePluginVizConfig({ pluginId }),
    columns: [],
    data: [],
  });
  await waitFor(() => {
    expect(queryClient.isFetching()).toBe(0);
  });
}

describe("PluginVizRenderer: rendering and loading", () => {
  beforeAll(async () => {
    // The first load of the runtime chunk compiles the plugin SDK, which can
    // outlast a findBy timeout. Later loads reuse it.
    await loadPluginVizRuntime();
  });

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    mocks.entries = [];
    vi.spyOn(Logger, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });


  it("draws a transform chart's output with the built-in bar chart", async () => {
    _renderChart({
      vizConfig: makePluginVizConfig({ pluginId: _addBundledPlugin() }),
    });

    expect(await screen.findByTestId("bar-chart")).toHaveAttribute(
      "data-x",
      "label",
    );
  });

  it("passes column settings to the transform as column names", async () => {
    const transform = vi.fn(makeCaseBarsFromRows);
    const pluginId = _addPluginWithBars(transform);

    _renderChart({ vizConfig: makePluginVizConfig({ pluginId }) });
    await screen.findByTestId("bar-chart");

    expect(transform).toHaveBeenCalledWith(
      expect.objectContaining({ settings: { labelColumn: "region" } }),
      expect.anything(),
    );
  });

  it("passes no value for a setting keyed like an Object member that is unset", async () => {
    const transform = vi.fn(makeCaseBarsFromRows);
    const pluginId = _addBundledPlugin({
      definition: definePlugin({ vizTypes: { "case-notes": { transform } } }),
    });

    _renderChart({
      vizConfig: makePluginVizConfig({
        pluginId,
        pluginVizId: "case-notes",
        columnSettings: {},
      }),
    });
    await screen.findByTestId("bar-chart");

    const [input] = transform.mock.calls[0] ?? [];
    expect(input?.settings.toString).toBeUndefined();
    expect(input?.settings.valueOf).toBeUndefined();
  });

  it("draws a component chart at the measured size", async () => {
    _renderChart({ vizConfig: makeDotsConfig(_addBundledPlugin()) });

    expect(await screen.findByTestId("case-dots")).toHaveAttribute(
      "data-width",
      "640",
    );
  });

  it("gives a component chart the plugin's strings through useT", async () => {
    _renderChart({ vizConfig: makeDotsConfig(_addBundledPlugin()) });

    expect(await screen.findByText("Cases by region")).toBeInTheDocument();
  });

  it("passes a component chart at most the component row limit", async () => {
    _renderChart({
      vizConfig: makeDotsConfig(_addBundledPlugin()),
      data: makeSampleRows(PLUGIN_VIZ_COMPONENT_ROW_LIMIT + 200),
    });

    expect(await screen.findByTestId("case-dots")).toHaveAttribute(
      "data-row-count",
      String(PLUGIN_VIZ_COMPONENT_ROW_LIMIT),
    );
  });

  it("tells a component chart that its rows were cut to the row limit", async () => {
    _renderChart({
      vizConfig: makeDotsConfig(_addBundledPlugin()),
      data: makeSampleRows(PLUGIN_VIZ_COMPONENT_ROW_LIMIT + 200),
    });

    expect(await screen.findByTestId("case-dots")).toHaveAttribute(
      "data-truncated",
      "true",
    );
  });

  it("draws a stored plugin chart with no plugin host or workspace mounted", async () => {
    // This file provides no ActivePluginsContext, so no plugin is installed,
    // and useCurrentWorkspace throws, as on a public dashboard link.
    _renderChart({
      vizConfig: makePluginVizConfig({ pluginId: _addBundledPlugin() }),
    });

    expect(await screen.findByTestId("bar-chart")).toBeInTheDocument();
  });

  it("shows the missing-plugin placeholder for a plugin this deployment does not bundle", async () => {
    _renderChart({ vizConfig: makePluginVizConfig({ pluginId: "avandar.removed" }) });

    expect(await screen.findByText("Plugin not available")).toBeInTheDocument();
  });

  it("shows the missing-plugin placeholder for a chart type the plugin does not declare", async () => {
    _renderChart({
      vizConfig: makePluginVizConfig({
        pluginId: _addBundledPlugin(),
        pluginVizId: "case-pies",
      }),
    });

    expect(await screen.findByText("Plugin not available")).toBeInTheDocument();
  });

  it("shows the invalid-settings placeholder for a stored config that fails validation", () => {
    _renderChart({
      vizConfig: {
        ...makePluginVizConfig({ pluginId: "avandar.case-charts" }),
        pluginId: "",
      },
    });

    expect(screen.getByText("Invalid chart settings")).toBeInTheDocument();
  });

  it("asks for a required setting that is unset", async () => {
    _renderChart({
      vizConfig: makePluginVizConfig({
        pluginId: _addBundledPlugin(),
        columnSettings: {},
      }),
    });

    expect(
      await screen.findByText("You haven't chosen: Label column"),
    ).toBeInTheDocument();
  });

  it("asks for a required column setting whose column left the result", async () => {
    _renderChart({
      vizConfig: makePluginVizConfig({
        pluginId: _addBundledPlugin(),
        columnSettings: { labelColumn: "district-id" as QueryColumn.Id },
      }),
    });

    expect(
      await screen.findByText("You haven't chosen: Label column"),
    ).toBeInTheDocument();
  });

  it("does not ask for a required column setting before the result has columns", async () => {
    await _renderChartWithoutColumns(_addBundledPlugin());

    expect(screen.queryByText("You haven't chosen: Label column")).toBeNull();
  });

  it("shows no loading status before the result has columns", async () => {
    await _renderChartWithoutColumns(_addBundledPlugin());

    expect(screen.queryByRole("status")).toBeNull();
  });

  it("does not run the plugin's transform before the result has columns", async () => {
    const transform = vi.fn(makeCaseBarsFromRows);

    await _renderChartWithoutColumns(_addPluginWithBars(transform));

    expect(transform).not.toHaveBeenCalled();
  });

  it("does not load the plugin code while a required setting is unset", async () => {
    const loadCode = vi.fn(() => {
      return Promise.resolve({ definition: CASE_CHARTS, messages: MESSAGES });
    });
    const pluginId = _addBundledPlugin({ loadCode });

    _renderChart({
      vizConfig: makePluginVizConfig({ pluginId, columnSettings: {} }),
    });
    await screen.findByText("You haven't chosen: Label column");

    expect(loadCode).not.toHaveBeenCalled();
  });

  it("shows a loader while the plugin code loads", async () => {
    const loadCode = vi.fn(() => {
      return new Promise<PluginCodeModule>(() => {});
    });
    const pluginId = _addBundledPlugin({ loadCode });

    _renderChart({ vizConfig: makePluginVizConfig({ pluginId }) });
    await waitFor(() => {
      expect(loadCode).toHaveBeenCalled();
    });

    expect(
      screen.getByRole("status", { name: "Loading chart" }),
    ).toBeInTheDocument();
  });

  it("shows that the chart couldn't load when the plugin code fails to load", async () => {
    const pluginId = _addBundledPlugin({
      loadCode: () => {
        return Promise.reject(new Error("chunk failed"));
      },
    });

    _renderChart({ vizConfig: makePluginVizConfig({ pluginId }) });

    expect(
      await screen.findByText("This chart couldn't load"),
    ).toBeInTheDocument();
  });

  it("draws the chart after a retry once the plugin code loads", async () => {
    let numLoads = 0;
    const pluginId = _addBundledPlugin({
      loadCode: () => {
        numLoads += 1;
        return numLoads === 1
          ? Promise.reject(new Error("chunk failed"))
          : Promise.resolve({ definition: CASE_CHARTS, messages: MESSAGES });
      },
    });
    _renderChart({ vizConfig: makePluginVizConfig({ pluginId }) });

    fireEvent.click(await screen.findByRole("button", { name: "Retry" }));

    expect(await screen.findByTestId("bar-chart")).toBeInTheDocument();
  });

});
