import { describe, expect, it } from "vitest";
import { makeValueAxisTickPropsFromExtent } from "@/lib/ui/viz/axis/makeValueAxisTickPropsFromExtent/makeValueAxisTickPropsFromExtent";
import type { AxisStyle } from "$/models/vizs/ChartStyle.types";
import type { ValueAxisData } from "@/lib/ui/viz/axis/makeValueAxisTickPropsFromExtent/makeValueAxisTickPropsFromExtent";

function _makeTicks(
  options: Partial<ValueAxisData> & { axisStyle?: AxisStyle },
): ReturnType<typeof makeValueAxisTickPropsFromExtent> {
  return makeValueAxisTickPropsFromExtent({
    extent: { min: 0, max: 24 },
    areValuesWhole: false,
    scale: "number",
    axisStyle: undefined,
    ...options,
  });
}

function _formatAll({
  values,
  ...options
}: Parameters<typeof _makeTicks>[0] & {
  values: readonly number[];
}): string[] {
  return values.map(_makeTicks(options).axisProps.tickFormatter);
}

describe("makeValueAxisTickPropsFromExtent: whole data", () => {
  it("allows only whole ticks", () => {
    const { axisProps } = _makeTicks({ areValuesWhole: true });
    expect(axisProps.allowDecimals).toBe(false);
    expect(axisProps.tickCount).toBeUndefined();
  });

  it.each([
    [0, 2],
    [1, 2],
    [2, 3],
    [3, 4],
  ])("gives a largest count of %i exactly %i ticks", (max, tickCount) => {
    const { axisProps } = _makeTicks({
      extent: { min: 0, max },
      areValuesWhole: true,
    });
    expect(axisProps.tickCount).toBe(tickCount);
  });

  it("leaves the tick count alone when a value is negative", () => {
    const { axisProps } = _makeTicks({
      extent: { min: -2, max: 2 },
      areValuesWhole: true,
    });
    expect(axisProps.allowDecimals).toBe(false);
    expect(axisProps.tickCount).toBeUndefined();
  });

  it("follows a typed fractional interval", () => {
    const { axisProps } = _makeTicks({
      extent: { min: 0, max: 2 },
      areValuesWhole: true,
      axisStyle: { tickInterval: 0.5 },
    });
    expect(axisProps.allowDecimals).toBeUndefined();
    expect(axisProps.ticks?.map(axisProps.tickFormatter)).toEqual([
      "0",
      "0.5",
      "1",
      "1.5",
      "2",
    ]);
  });

  it("allows fractional ticks when a typed bound is fractional", () => {
    const { axisProps } = _makeTicks({
      areValuesWhole: true,
      axisStyle: { max: 7.5 },
    });
    expect(axisProps.allowDecimals).toBeUndefined();
  });
});

describe("makeValueAxisTickPropsFromExtent: tick labels", () => {
  it("shows whole ticks without decimals", () => {
    expect(
      _formatAll({ values: [0, 6, 12, 18, 24], areValuesWhole: true }),
    ).toEqual(["0", "6", "12", "18", "24"]);
  });

  it("shows only the decimals each tick needs", () => {
    expect(
      _formatAll({
        values: [0, 2.5, 5, 7.5, 10],
        extent: { min: 0, max: 9.8 },
      }),
    ).toEqual(["0", "2.5", "5", "7.5", "10"]);
    expect(
      _formatAll({
        values: [0, 0.0095, 0.019],
        extent: { min: 0, max: 0.037 },
      }),
    ).toEqual(["0", "0.0095", "0.019"]);
  });

  it("shortens ticks of 1,000 or more", () => {
    expect(
      _formatAll({
        values: [0, 500, 1000, 1500, 2000],
        extent: { min: 0, max: 1900 },
      }),
    ).toEqual(["0", "500", "1K", "1.5K", "2K"]);
    expect(
      _formatAll({
        values: [600_000, 2_300_000],
        extent: { min: 0, max: 2.4e6 },
      }),
    ).toEqual(["600K", "2.3M"]);
  });

  it("uses full numbers when the short form would repeat a label", () => {
    expect(
      _formatAll({
        values: [10_000, 10_003, 10_006, 10_009, 10_010],
        extent: { min: 10_000, max: 10_010 },
        areValuesWhole: true,
        axisStyle: { min: 10_000 },
      }),
    ).toEqual(["10,000", "10,003", "10,006", "10,009", "10,010"]);
  });

  it("shortens typed ticks that need at most 2 decimals", () => {
    const { axisProps } = _makeTicks({
      extent: { min: 0, max: 2500 },
      axisStyle: { tickInterval: 1250 },
    });
    expect(axisProps.ticks?.map(axisProps.tickFormatter)).toEqual([
      "0",
      "1.25K",
      "2.5K",
    ]);
  });

  it("never prints a negative zero", () => {
    expect(_formatAll({ values: [-0] })).toEqual(["0"]);
  });
});

describe("makeValueAxisTickPropsFromExtent: percent scale", () => {
  it("shows percentages", () => {
    expect(
      _formatAll({
        values: [0, 0.25, 0.5, 0.75, 1],
        extent: { min: 0, max: 1 },
        scale: "percent",
      }),
    ).toEqual(["0%", "25%", "50%", "75%", "100%"]);
  });

  it("shows the decimals a typed percent interval needs", () => {
    const { axisProps } = _makeTicks({
      extent: { min: 0, max: 1 },
      scale: "percent",
      axisStyle: { tickInterval: 0.125 },
    });
    expect(axisProps.ticks?.slice(0, 3).map(axisProps.tickFormatter)).toEqual([
      "0%",
      "12.5%",
      "25%",
    ]);
  });

  it("allows fractional percent ticks even when raw series values are whole", () => {
    const { axisProps } = _makeTicks({
      extent: { min: 0, max: 1 },
      areValuesWhole: true,
      scale: "percent",
    });
    expect(axisProps.allowDecimals).toBeUndefined();
    expect(axisProps.tickCount).toBeUndefined();
  });
});

describe("makeValueAxisTickPropsFromExtent: sample labels", () => {
  it("covers the longest label the axis can show", () => {
    const { sampleLabels } = _makeTicks({
      extent: { min: 1_000_000, max: 1_000_010 },
      axisStyle: { min: 1_000_000 },
    });
    expect(sampleLabels).toContain("1,000,002.5");
  });

  it("is empty when there are no numbers to show", () => {
    expect(_makeTicks({ extent: undefined }).sampleLabels).toEqual([]);
  });
});
