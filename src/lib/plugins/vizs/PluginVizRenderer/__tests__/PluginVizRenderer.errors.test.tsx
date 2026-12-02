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
  CaseRings,
  COLUMNS,
  CrashingChart,
  DATA,
  makeCaseBarsFromRows,
  makeDotsConfig,
  makePluginVizConfig,
  makeRingsConfig,
  makeSampleRows,
  REGION_ID,
  TwoRowCrashingChart,
  UnlabelledCrashingRings,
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

function _makeChartElement(options: ChartOptions): JSX.Element {
  return (
    <QueryClientProvider client={queryClient}>
      <PluginVizRenderer
        columns={options.columns ?? COLUMNS}
        data={options.data ?? DATA}
        vizConfig={options.vizConfig}
        isTruncated={options.isTruncated}
      />
    </QueryClientProvider>
  );
}

function _renderChart(options: ChartOptions): ReturnType<typeof render> {
  return render(_makeChartElement(options));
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

describe("PluginVizRenderer: errors and truncation", () => {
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


  it("shows that the chart couldn't render when the transform throws", async () => {
    const pluginId = _addPluginWithBars(() => {
      throw new Error("boom");
    });

    _renderChart({ vizConfig: makePluginVizConfig({ pluginId }) });

    expect(
      await screen.findByText("Case bars couldn't render"),
    ).toBeInTheDocument();
  });

  it("logs a failed transform with the plugin and chart ids", async () => {
    const pluginId = _addPluginWithBars(() => {
      throw new Error("boom");
    });

    _renderChart({ vizConfig: makePluginVizConfig({ pluginId }) });
    await screen.findByText("Case bars couldn't render");

    expect(Logger.error).toHaveBeenCalledWith(
      "Plugin chart failed to render",
      expect.objectContaining({ pluginId, pluginVizId: "case-bars" }),
    );
  });

  it("shows that the chart couldn't render when the transform returns a spec with no series", async () => {
    const pluginId = _addPluginWithBars((input) => {
      return {
        rows: input.rows,
        chart: { kind: "bar", xColumn: "region", series: [] },
      };
    });

    _renderChart({ vizConfig: makePluginVizConfig({ pluginId }) });

    expect(
      await screen.findByText("Case bars couldn't render"),
    ).toBeInTheDocument();
  });

  it("shows that the chart couldn't render when the chart spec names a column the rows lack", async () => {
    const pluginId = _addPluginWithBars((input) => {
      return {
        rows: input.rows,
        chart: {
          kind: "bar",
          xColumn: "district",
          series: [{ column: "cases" }],
        },
      };
    });

    _renderChart({ vizConfig: makePluginVizConfig({ pluginId }) });

    expect(
      await screen.findByText("Case bars couldn't render"),
    ).toBeInTheDocument();
  });

  it("shows that the chart couldn't render when a transformed row is null", async () => {
    const pluginId = _addPluginWithBars(() => {
      return {
        rows: [{ label: "North", cases: 3 }, null],
        chart: { kind: "bar", xColumn: "label", series: [{ column: "cases" }] },
      } as unknown as PluginVizTransformResult;
    });

    _renderChart({ vizConfig: makePluginVizConfig({ pluginId }) });

    expect(
      await screen.findByText("Case bars couldn't render"),
    ).toBeInTheDocument();
  });

  it("contains to the chart a row value that throws while the chart draws", async () => {
    // React and the boundary both log the crash. Keep the test output clean.
    vi.spyOn(console, "error").mockImplementation(() => {});
    const unprintableLabel = {
      toString(): never {
        throw new Error("cannot print");
      },
    };
    const pluginId = _addPluginWithBars(() => {
      return {
        rows: [{ label: unprintableLabel, cases: 3 }],
        chart: { kind: "bar", xColumn: "label", series: [{ column: "cases" }] },
      };
    });

    _renderChart({ vizConfig: makePluginVizConfig({ pluginId }) });

    expect(
      await screen.findByText("Case bars couldn't render"),
    ).toBeInTheDocument();
  });

  it("shows that the chart couldn't render when the component throws", async () => {
    // React and the boundary both log the crash. Keep the test output clean.
    vi.spyOn(console, "error").mockImplementation(() => {});
    const pluginId = _addBundledPlugin({
      definition: definePlugin({
        vizTypes: { "case-dots": { Component: CrashingChart } },
      }),
    });

    _renderChart({ vizConfig: makeDotsConfig(pluginId) });

    expect(
      await screen.findByText("Case dots couldn't render"),
    ).toBeInTheDocument();
  });

  it("draws a crashed component chart again once its data changes", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const vizConfig = makeDotsConfig(
      _addBundledPlugin({
        definition: definePlugin({
          vizTypes: { "case-dots": { Component: TwoRowCrashingChart } },
        }),
      }),
    );
    const { rerender } = _renderChart({ vizConfig });
    await screen.findByText("Case dots couldn't render");

    rerender(_makeChartElement({ vizConfig, data: makeSampleRows(3) }));

    expect(await screen.findByTestId("case-dots")).toBeInTheDocument();
  });

  it("draws a crashed component chart again once its settings change", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const pluginId = _addBundledPlugin({
      definition: definePlugin({
        vizTypes: { "case-rings": { Component: UnlabelledCrashingRings } },
      }),
    });
    const { rerender } = _renderChart({
      vizConfig: makeRingsConfig(pluginId),
    });
    await screen.findByText("Case rings couldn't render");

    rerender(
      _makeChartElement({
        vizConfig: makeRingsConfig(pluginId, { labelColumn: REGION_ID }),
      }),
    );

    expect(await screen.findByTestId("case-rings")).toBeInTheDocument();
  });

  it("draws another chart type in place of a crashed one with the same settings", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const pluginId = _addBundledPlugin({
      definition: definePlugin({
        vizTypes: {
          "case-dots": { Component: CrashingChart },
          "case-rings": { Component: CaseRings },
        },
      }),
    });
    // Neither chart type has a setting with a value, so both read `{}`.
    const { rerender } = _renderChart({ vizConfig: makeDotsConfig(pluginId) });
    await screen.findByText("Case dots couldn't render");

    rerender(_makeChartElement({ vizConfig: makeRingsConfig(pluginId) }));

    expect(await screen.findByTestId("case-rings")).toBeInTheDocument();
  });

  it("shows that the chart couldn't render when the plugin code declares no such chart", async () => {
    const pluginId = _addBundledPlugin({
      definition: definePlugin({ vizTypes: {} }),
    });

    _renderChart({ vizConfig: makePluginVizConfig({ pluginId }) });

    expect(
      await screen.findByText("Case bars couldn't render"),
    ).toBeInTheDocument();
  });

  it("notes how many rows a truncated result's chart was built from", async () => {
    _renderChart({
      vizConfig: makePluginVizConfig({ pluginId: _addBundledPlugin() }),
      isTruncated: true,
    });

    expect(
      await screen.findByText("Built from the first 2 rows of the result."),
    ).toBeInTheDocument();
  });

  it("notes a truncated result's chart built from one row in the singular", async () => {
    _renderChart({
      vizConfig: makePluginVizConfig({ pluginId: _addBundledPlugin() }),
      data: makeSampleRows(1),
      isTruncated: true,
    });

    expect(
      await screen.findByText("Built from the first row of the result."),
    ).toBeInTheDocument();
  });

  it("shows no truncation note for a complete result", async () => {
    _renderChart({
      vizConfig: makePluginVizConfig({ pluginId: _addBundledPlugin() }),
    });
    await screen.findByTestId("bar-chart");

    expect(screen.queryByText(/Built from the first/)).toBeNull();
  });
});
