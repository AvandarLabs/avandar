import { LineChartTestFixtures } from "./LineChartTestFixtures";
import type { ReactElement } from "react";

const {
  expect,
  it,
  mantineLineChartMock,
  lastProps,
  measuredPlot,
  renderLine,
  LINE_BASELINE,
} = LineChartTestFixtures;

it("series curveType reaches the series entry", () => {
  renderLine({
    ...LINE_BASELINE,
    series: [{ renderAs: "line", key: "v", curveType: "linear" }],
  });
  const props = lastProps<{
    series: ReadonlyArray<{ name: string; curveType?: string }>;
  }>(mantineLineChartMock);
  expect(props.series[0]?.curveType).toBe("linear");
});

it("series strokeWidth flows through lineProps", () => {
  renderLine({
    ...LINE_BASELINE,
    series: [{ renderAs: "line", key: "v", strokeWidth: 4 }],
  });
  const props = lastProps<{
    lineProps: (s: { name: string }) => { strokeWidth?: number };
  }>(mantineLineChartMock);
  expect(props.lineProps({ name: "v" }).strokeWidth).toBe(4);
});

it("series withDots flows through lineProps.dot", () => {
  renderLine({
    ...LINE_BASELINE,
    series: [{ renderAs: "line", key: "v", withDots: false }],
  });
  const props = lastProps<{
    lineProps: (s: { name: string }) => { dot?: boolean };
  }>(mantineLineChartMock);
  expect(props.lineProps({ name: "v" }).dot).toBe(false);
});

it("passes an explicit Y domain and generated ticks", () => {
  renderLine({
    ...LINE_BASELINE,
    chartStyle: { yAxis: { min: 0, max: 10, tickInterval: 5 } },
  });
  const props = lastProps<{
    yAxisProps?: { domain?: unknown; ticks?: number[] };
  }>(mantineLineChartMock);
  expect(props.yAxisProps?.domain).toEqual([0, 10]);
  expect(props.yAxisProps?.ticks).toEqual([0, 5, 10]);
});

it("never stacks when deriving the Y extent", () => {
  renderLine({
    ...LINE_BASELINE,
    series: [
      { renderAs: "line", key: "v" },
      { renderAs: "line", key: "w" },
    ],
    chartStyle: { yAxis: { tickInterval: 1 } },
  });
  // Largest single value is 5, not the row sum of 6.
  const props = lastProps<{ yAxisProps?: { domain?: unknown } }>(
    mantineLineChartMock,
  );
  expect(props.yAxisProps?.domain).toEqual([0, 5]);
});

it("draws straight segments when no curve is saved", () => {
  renderLine(LINE_BASELINE);
  const props = lastProps<{ series: ReadonlyArray<{ curveType?: string }> }>(
    mantineLineChartMock,
  );
  expect(props.series[0]?.curveType).toBe("linear");
});

it("turns X labels to the angle someone chose", () => {
  Object.assign(measuredPlot, {
    chartHeight: 400,
    plotArea: { x: 64, y: 5, width: 500, height: 300 },
  });
  renderLine({
    ...LINE_BASELINE,
    chartStyle: { xAxis: { tickAngle: 45 } },
  });
  const { xAxisProps } = lastProps<{
    xAxisProps: { tick: (props: object) => ReactElement<{ angle: number }> };
  }>(mantineLineChartMock);
  const tick = xAxisProps.tick({ x: 100, y: 20, payload: { index: 1 } });
  expect(tick.props).toMatchObject({ angle: 45, label: { fullText: "b" } });
});

it("labels a date axis at the detail its dates have", () => {
  Object.assign(measuredPlot, {
    chartHeight: 400,
    plotArea: { x: 64, y: 5, width: 500, height: 300 },
  });
  renderLine({
    ...LINE_BASELINE,
    data: [
      { x: "2024-01-01", v: 1 },
      { x: "2024-02-01", v: 2 },
    ],
    dateColumns: new Set(["x"]),
  });
  const { xAxisProps } = lastProps<{
    xAxisProps: { tick: (props: object) => ReactElement };
  }>(mantineLineChartMock);
  const tick = xAxisProps.tick({ x: 100, y: 20, payload: { index: 1 } });
  expect(tick.props).toMatchObject({ label: { fullText: "Feb 2024" } });
});
