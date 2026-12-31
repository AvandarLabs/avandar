import { beforeEach, expect, it, vi } from "vitest";
import { AvandarAppProvider } from "@/components/providers/AvandarAppProvider";
import { LineChart } from "@/lib/ui/viz/LineChart/LineChart";
import { render } from "@/test-utils";
import type { UiVizConfig } from "$/models/vizs/UiVizConfig/UiVizConfig.types";
import type { UnknownDataFrame } from "@avandar/utils";
import type { ReactNode } from "react";

type UiVizConfigLine = Extract<UiVizConfig, { vizType: "line" }>;

/** What Recharts tells a chart's children about its size. */
type MeasuredPlot = {
  chartHeight: number | undefined;
  plotArea: { x: number; y: number; width: number; height: number } | undefined;
};

const mantineLineChartMock = vi.fn();

const measuredPlot = vi.hoisted((): MeasuredPlot => {
  return { chartHeight: undefined, plotArea: undefined };
});

vi.mock("recharts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("recharts")>();
  return {
    ...actual,
    useChartHeight: () => {
      return measuredPlot.chartHeight;
    },
    usePlotArea: () => {
      return measuredPlot.plotArea;
    },
  };
});

vi.mock("@mantine/charts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@mantine/charts")>();
  return {
    ...actual,
    LineChart: (props: { children?: ReactNode }) => {
      mantineLineChartMock(props);
      return <svg data-testid="mantine-line">{props.children}</svg>;
    },
  };
});

const DATA = [
  { x: "a", v: 1, w: 5 },
  { x: "b", v: 2, w: 4 },
  { x: "c", v: 3, w: 3 },
];

function lastProps<T>(mock: ReturnType<typeof vi.fn>): T {
  const call = mock.mock.lastCall;
  if (call === undefined) {
    throw new Error("Mock was not called");
  }
  return call[0] as T;
}

beforeEach(() => {
  mantineLineChartMock.mockClear();
  Object.assign(measuredPlot, {
    chartHeight: undefined,
    plotArea: undefined,
  });
});

function renderLine({
  data = DATA,
  dateColumns,
  ...config
}: UiVizConfigLine & {
  data?: UnknownDataFrame;
  dateColumns?: ReadonlySet<string>;
}): void {
  render(
    <AvandarAppProvider>
      <LineChart
        data={data}
        dateColumns={dateColumns}
        height={400}
        xAxisKey={config.xAxisKey ?? "x"}
        series={config.series}
        withLegend={config.withLegend}
        chartStyle={config.chartStyle}
      />
    </AvandarAppProvider>,
  );
}

const LINE_BASELINE: UiVizConfigLine = {
  vizType: "line",
  xAxisKey: "x",
  series: [{ renderAs: "line", key: "v" }],
  withLegend: true,
};

/**
 * Setup for the `LineChart` props tests, which check that each chart and
 * series setting in a line `UiVizConfig` reaches the right prop on the chart
 * it renders. Importing it mocks Mantine's `LineChart` to record its props,
 * and `renderLine` and `lastProps` render a config and read them back.
 */
export const LineChartTestFixtures = {
  /** Expect used by the line chart test assertions. */
  expect,
  /** It used by the line chart test assertions. */
  it,
  /** Mantine line chart mock used by the line chart test assertions. */
  mantineLineChartMock,
  /** Last props used by the line chart test assertions. */
  lastProps,
  /** The plot size the chart reports. Set it to lay out X labels. */
  measuredPlot,
  /** Renders line. */
  renderLine,
  /** Line baseline used by the line chart test assertions. */
  LINE_BASELINE,
};
