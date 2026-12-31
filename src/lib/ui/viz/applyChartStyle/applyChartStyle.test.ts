import { describe, expect, it } from "vitest";
import { applyChartStyle } from "@/lib/ui/viz/applyChartStyle/applyChartStyle";
import type { ValueAxisData } from "@/lib/ui/viz/axis/makeValueAxisTickPropsFromExtent/makeValueAxisTickPropsFromExtent";

function _makeAxisData(overrides: Partial<ValueAxisData> = {}): ValueAxisData {
  return {
    extent: { min: 0, max: 100 },
    areValuesWhole: true,
    scale: "number",
    ...overrides,
  };
}

describe("applyChartStyle: no axis scale settings", () => {
  it("passes no domain or ticks when nothing is configured", () => {
    const result = applyChartStyle({ yAxisData: _makeAxisData() });
    expect(result.yAxisProps?.domain).toBeUndefined();
    expect(result.yAxisProps?.ticks).toBeUndefined();
  });

  it("passes no tick object when no tick setting is configured", () => {
    const result = applyChartStyle({
      style: { xAxis: { label: "Month" } },
    });
    expect(result.xAxisProps?.tick).toBeUndefined();
  });
});

describe("applyChartStyle: value labels", () => {
  it("disallows fractional Y ticks and leaves decimals off whole labels", () => {
    const result = applyChartStyle({ yAxisData: _makeAxisData() });
    expect(result.yAxisProps?.tickFormatter?.(25, 0)).toBe("25");
    expect(result.yAxisProps?.allowDecimals).toBe(false);
  });

  it("widens the Y axis when its labels need more room", () => {
    const short = applyChartStyle({ yAxisData: _makeAxisData() });
    const long = applyChartStyle({
      style: { yAxis: { min: 1_234_567, max: 1_234_570, tickInterval: 1 } },
      yAxisData: _makeAxisData(),
    });
    expect(long.yAxisProps?.tickFormatter?.(1_234_568, 0)).toBe("1,234,568");
    expect(short.yAxisProps?.width).toBe(64);
    expect(Number(long.yAxisProps?.width)).toBeGreaterThan(64);
  });
});

describe("applyChartStyle: tick defaults merge", () => {
  it("keeps the theme-following fill when only an angle is set", () => {
    const result = applyChartStyle({
      style: { xAxis: { tickAngle: -90 } },
      xAxisData: _makeAxisData(),
      axisRoles: { x: "value", y: "value" },
    });
    expect(result.xAxisProps?.tick).toMatchObject({
      fill: "currentColor",
      fontSize: 12,
      angle: -90,
      textAnchor: "end",
    });
  });

  it("lets an explicit tick color win over the default fill", () => {
    const result = applyChartStyle({
      style: { xAxis: { tickColor: "#00ff00" } },
    });
    expect(result.xAxisProps?.tick).toMatchObject({
      fill: "#00ff00",
      fontSize: 12,
    });
  });
});

describe("applyChartStyle: axis roles gate the value settings", () => {
  it("resolves a value Y axis", () => {
    const result = applyChartStyle({
      style: { yAxis: { min: 0, max: 100, tickInterval: 25 } },
      yAxisData: _makeAxisData(),
      axisRoles: { x: "category", y: "value" },
    });
    expect(result.yAxisProps?.domain).toEqual([0, 100]);
    expect(result.yAxisProps?.ticks).toEqual([0, 25, 50, 75, 100]);
  });

  it("ignores value settings on a category X axis", () => {
    const result = applyChartStyle({
      style: { xAxis: { min: 0, max: 100 } },
      xAxisData: _makeAxisData(),
      axisRoles: { x: "category", y: "value" },
    });
    expect(result.xAxisProps?.domain).toBeUndefined();
  });

  it("resolves a value X axis for scatter-style charts", () => {
    const result = applyChartStyle({
      style: { xAxis: { min: 0, max: 100 } },
      xAxisData: _makeAxisData(),
      axisRoles: { x: "value", y: "value" },
    });
    expect(result.xAxisProps?.domain).toEqual([0, 100]);
  });
});

describe("applyChartStyle: rotation", () => {
  it("forces every value label and grows the axis when rotated", () => {
    const result = applyChartStyle({
      style: { xAxis: { tickAngle: -90 } },
      xAxisData: _makeAxisData({ extent: { min: 0, max: 1_000_000 } }),
      axisRoles: { x: "value", y: "value" },
    });
    expect(result.xAxisProps?.interval).toBe(0);
    expect(result.xAxisProps?.height).toBeGreaterThan(30);
  });

  it("leaves interval and height alone when unrotated", () => {
    const result = applyChartStyle({
      style: { xAxis: { label: "Month" } },
    });
    expect(result.xAxisProps?.interval).toBeUndefined();
    expect(result.xAxisProps?.height).toBeUndefined();
  });
});

describe("applyChartStyle: base chart props", () => {
  it("layers baseXAxisProps underneath", () => {
    const padding = { left: 30, right: 30 };
    const result = applyChartStyle({
      baseXAxisProps: { padding },
    });
    expect(result.xAxisProps?.padding).toEqual(padding);
  });

  it("lets the category label layout win over the base props", () => {
    const result = applyChartStyle({
      baseXAxisProps: { padding: { left: 30, right: 30 }, height: 30 },
      xAxisLayoutProps: { padding: { left: 60, right: 30 }, height: 90 },
    });
    expect(result.xAxisProps).toMatchObject({
      padding: { left: 60, right: 30 },
      height: 90,
    });
  });

  it("ignores the category label layout on a value X axis", () => {
    const result = applyChartStyle({
      xAxisLayoutProps: { height: 90 },
      xAxisData: _makeAxisData(),
      axisRoles: { x: "value", y: "value" },
    });
    expect(result.xAxisProps?.height).toBeUndefined();
  });

  it("maps hide to withXAxis and withYAxis", () => {
    const result = applyChartStyle({
      style: {
        xAxis: { hide: true },
        yAxis: { hide: true },
      },
    });
    expect(result.withXAxis).toBe(false);
    expect(result.withYAxis).toBe(false);
  });
});
