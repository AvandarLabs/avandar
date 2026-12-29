import { beforeEach, expect, it, vi } from "vitest";
import { AvandarAppProvider } from "@/components/providers/AvandarAppProvider";
import { BarChart } from "@/lib/ui/viz/BarChart/BarChart";
import { render } from "@/test-utils";
import type { UiVizConfig } from "$/models/vizs/UiVizConfig/UiVizConfig.types";
import type { UnknownDataFrame } from "@avandar/utils";
import type { ReactNode } from "react";

type UiVizConfigBar = Extract<UiVizConfig, { vizType: "bar" }>;

/** What Recharts tells a chart's children about its size. */
type MeasuredPlot = {
  chartHeight: number | undefined;
  plotArea: { x: number; y: number; width: number; height: number } | undefined;
};

const mantineBarChartMock = vi.fn();

const mantineCompositeChartMock = vi.fn();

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
    BarChart: (props: { children?: ReactNode }) => {
      mantineBarChartMock(props);
      return <svg data-testid="mantine-bar">{props.children}</svg>;
    },
    CompositeChart: (props: { children?: ReactNode }) => {
      mantineCompositeChartMock(props);
      return <svg data-testid="mantine-composite">{props.children}</svg>;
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
  mantineBarChartMock.mockClear();
  Object.assign(measuredPlot, {
    chartHeight: undefined,
    plotArea: undefined,
  });

  mantineCompositeChartMock.mockClear();
});

function renderBar({
  data = DATA,
  ...config
}: UiVizConfigBar & { data?: UnknownDataFrame }): void {
  render(
    <AvandarAppProvider>
      <BarChart
        data={data}
        height={400}
        xAxisKey={config.xAxisKey ?? "x"}
        series={config.series}
        layout={config.layout}
        barGap={config.barGap}
        withLegend={config.withLegend}
        chartStyle={config.chartStyle}
      />
    </AvandarAppProvider>,
  );
}

const BAR_BASELINE: UiVizConfigBar = {
  vizType: "bar",
  xAxisKey: "x",
  series: [{ renderAs: "bar", key: "v" }],
  layout: "group",
  withLegend: true,
};

/**
 * Setup for the `BarChart` props tests, which check that each chart and
 * series setting in a bar `UiVizConfig` reaches the right prop on the chart
 * it renders. Importing it mocks Mantine's `BarChart` and `CompositeChart`
 * to record their props, and `renderBar` and `lastProps` render a config and
 * read those props back.
 */
export const BarChartTestFixtures = {
  /** Expect used by the bar chart test assertions. */
  expect,
  /** It used by the bar chart test assertions. */
  it,
  /** Mantine bar chart mock used by the bar chart test assertions. */
  mantineBarChartMock,
  /** Mantine composite chart mock used by the bar chart test assertions. */
  mantineCompositeChartMock,
  /** Last props used by the bar chart test assertions. */
  lastProps,
  /** The plot size the chart reports. Set it to lay out X labels. */
  measuredPlot,
  /** Renders bar. */
  renderBar,
  /** Bar baseline used by the bar chart test assertions. */
  BAR_BASELINE,
};
