import { BarChartTestFixtures } from "./BarChartTestFixtures";
import type { ReactElement } from "react";
import type { YAxisProps } from "recharts";

const {
  expect,
  it,
  mantineBarChartMock,
  lastProps,
  measuredPlot,
  renderBar,
  BAR_BASELINE,
} = BarChartTestFixtures;

it("slants long X labels, grows the axis, and keeps every label", () => {
  // Three 14-character names are wider than their share of a 200px plot.
  Object.assign(measuredPlot, {
    chartHeight: 400,
    plotArea: { x: 64, y: 5, width: 200, height: 300 },
  });
  renderBar({
    ...BAR_BASELINE,
    data: [
      { x: "Septemberfest1", v: 1 },
      { x: "Septemberfest2", v: 2 },
      { x: "Septemberfest3", v: 3 },
    ],
  });
  const { xAxisProps } = lastProps<{
    xAxisProps: {
      tick: (props: object) => ReactElement<{ angle: number }>;
      interval?: number;
      height?: number;
    };
  }>(mantineBarChartMock);
  const tick = xAxisProps.tick({ x: 100, y: 20, payload: { index: 0 } });
  expect(tick.props.angle).toBe(-45);
  expect(xAxisProps.interval).toBe(0);
  expect(xAxisProps.height).toBeGreaterThan(30);
});

it("leaves X labels to Recharts until the chart is measured", () => {
  renderBar(BAR_BASELINE);
  const props = lastProps<{ xAxisProps?: { tick?: unknown } }>(
    mantineBarChartMock,
  );
  expect(props.xAxisProps?.tick).toBeUndefined();
});

it("labels a count axis with whole numbers", () => {
  renderBar(BAR_BASELINE);
  const { yAxisProps } = lastProps<{ yAxisProps: YAxisProps }>(
    mantineBarChartMock,
  );
  expect(yAxisProps.allowDecimals).toBe(false);
  expect(yAxisProps.tickFormatter?.(2, 0)).toBe("2");
});

it("labels a 100% stacked axis with percentages", () => {
  renderBar({ ...BAR_BASELINE, layout: "percent" });
  const { yAxisProps } = lastProps<{ yAxisProps: YAxisProps }>(
    mantineBarChartMock,
  );
  expect(yAxisProps.tickFormatter?.(0.5, 0)).toBe("50%");
});
