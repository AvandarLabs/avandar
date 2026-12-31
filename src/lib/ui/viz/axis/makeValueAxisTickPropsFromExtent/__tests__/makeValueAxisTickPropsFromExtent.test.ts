import { describe, expect, it } from "vitest";
import { makeValueAxisDataFromSeries } from "@/lib/ui/viz/axis/makeValueAxisDataFromSeries";
import { makeValueAxisTickPropsFromExtent } from "@/lib/ui/viz/axis/makeValueAxisTickPropsFromExtent/makeValueAxisTickPropsFromExtent";
import { ValueAxisTickTestFixtures } from "./ValueAxisTickTestFixtures";

describe("makeValueAxisTickPropsFromExtent: whole data", () => {
  it("allows only whole ticks", () => {
    const { axisProps } = ValueAxisTickTestFixtures.makeTickProps({
      areValuesWhole: true,
    });
    expect(axisProps.allowDecimals).toBe(false);
    expect(axisProps.tickCount).toBeUndefined();
  });

  it.each([
    [0, 2],
    [1, 2],
    [2, 3],
    [3, 4],
  ])("gives a largest count of %i exactly %i ticks", (max, tickCount) => {
    const { axisProps } = ValueAxisTickTestFixtures.makeTickProps({
      extent: { min: 0, max },
      areValuesWhole: true,
    });
    expect(axisProps.tickCount).toBe(tickCount);
  });

  it("leaves the tick count alone when a value is negative", () => {
    const { axisProps } = ValueAxisTickTestFixtures.makeTickProps({
      extent: { min: -2, max: 2 },
      areValuesWhole: true,
    });
    expect(axisProps.allowDecimals).toBe(false);
    expect(axisProps.tickCount).toBeUndefined();
  });

  it("follows a typed fractional interval", () => {
    const { axisProps } = ValueAxisTickTestFixtures.makeTickProps({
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
    const { axisProps } = ValueAxisTickTestFixtures.makeTickProps({
      areValuesWhole: true,
      axisStyle: { max: 7.5 },
    });
    expect(axisProps.allowDecimals).toBeUndefined();
  });
});

describe("makeValueAxisTickPropsFromExtent: tick labels", () => {
  it("shows whole ticks without decimals", () => {
    expect(
      ValueAxisTickTestFixtures.formatTickLabels({
        values: [0, 6, 12, 18, 24],
        areValuesWhole: true,
      }),
    ).toEqual(["0", "6", "12", "18", "24"]);
  });

  it("shows only the decimals each tick needs", () => {
    expect(
      ValueAxisTickTestFixtures.formatTickLabels({
        values: [0, 2.5, 5, 7.5, 10],
        extent: { min: 0, max: 9.8 },
      }),
    ).toEqual(["0", "2.5", "5", "7.5", "10"]);
    expect(
      ValueAxisTickTestFixtures.formatTickLabels({
        values: [0, 0.0095, 0.019],
        extent: { min: 0, max: 0.037 },
      }),
    ).toEqual(["0", "0.0095", "0.019"]);
  });

  it("shortens ticks of 1,000 or more", () => {
    expect(
      ValueAxisTickTestFixtures.formatTickLabels({
        values: [0, 500, 1000, 1500, 2000],
        extent: { min: 0, max: 1900 },
      }),
    ).toEqual(["0", "500", "1K", "1.5K", "2K"]);
    expect(
      ValueAxisTickTestFixtures.formatTickLabels({
        values: [600_000, 2_300_000],
        extent: { min: 0, max: 2.4e6 },
      }),
    ).toEqual(["600K", "2.3M"]);
  });

  it("uses full numbers when the short form would repeat a label", () => {
    expect(
      ValueAxisTickTestFixtures.formatTickLabels({
        values: [10_000, 10_003, 10_006, 10_009, 10_010],
        extent: { min: 10_000, max: 10_010 },
        areValuesWhole: true,
        axisStyle: { min: 10_000 },
      }),
    ).toEqual(["10,000", "10,003", "10,006", "10,009", "10,010"]);
  });

  it("shortens typed ticks that need at most 2 decimals", () => {
    const { axisProps } = ValueAxisTickTestFixtures.makeTickProps({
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
    expect(
      ValueAxisTickTestFixtures.formatTickLabels({ values: [-0] }),
    ).toEqual(["0"]);
  });
});

describe("makeValueAxisTickPropsFromExtent: percent scale", () => {
  it("shows percentages", () => {
    expect(
      ValueAxisTickTestFixtures.formatTickLabels({
        values: [0, 0.25, 0.5, 0.75, 1],
        extent: { min: 0, max: 1 },
        scale: "percent",
      }),
    ).toEqual(["0%", "25%", "50%", "75%", "100%"]);
  });

  it("shows the decimals a typed percent interval needs", () => {
    const { axisProps } = ValueAxisTickTestFixtures.makeTickProps({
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
    const { axisProps } = ValueAxisTickTestFixtures.makeTickProps({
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
    const { sampleLabels } = ValueAxisTickTestFixtures.makeTickProps({
      extent: { min: 1_000_000, max: 1_000_010 },
      axisStyle: { min: 1_000_000 },
    });
    expect(sampleLabels).toContain("1,000,002.5");
  });

  it("is empty when there are no numbers to show", () => {
    expect(
      ValueAxisTickTestFixtures.makeTickProps({ extent: undefined })
        .sampleLabels,
    ).toEqual([]);
  });
});

describe("makeValueAxisTickPropsFromExtent: negative automatic ranges", () => {
  it("formats narrow unstacked all-negative integers as five distinct exact labels", () => {
    const expected = ["-10,004", "-10,003", "-10,002", "-10,001", "-10,000"];
    const result = ValueAxisTickTestFixtures.makeTickProps({
      extent: { min: -10_004, max: -10_000 },
      areValuesWhole: true,
    });
    expect(
      [-10_004, -10_003, -10_002, -10_001, -10_000].map(
        result.axisProps.tickFormatter,
      ),
    ).toEqual(expected);
    expect(result.sampleLabels).toEqual(expected);
  });

  it("formats narrow unstacked all-negative decimals at step 0.01 distinctly", () => {
    expect(
      ValueAxisTickTestFixtures.formatTickLabels({
        extent: { min: -100.04, max: -100 },
        values: [-100.04, -100.03, -100.02, -100.01, -100],
      }),
    ).toEqual(["-100.04", "-100.03", "-100.02", "-100.01", "-100"]);
  });

  it("includes zero at the top of the sampled range when series are stacked", () => {
    const axisData = makeValueAxisDataFromSeries({
      data: [{ v: -10_004 }, { v: -10_000 }],
      series: [{ key: "v", stackId: "stack" }],
    });
    expect(axisData.isStacked).toBe(true);
    const { axisProps, sampleLabels } = makeValueAxisTickPropsFromExtent({
      ...axisData,
      axisStyle: undefined,
    });
    expect(
      [-12_000, -9_000, -6_000, -3_000, 0].map(axisProps.tickFormatter),
    ).toEqual(["-12K", "-9K", "-6K", "-3K", "0"]);
    expect(sampleLabels.at(-1)).toBe("0");
  });

  it("preserves fractional precision for a single negative fractional value", () => {
    expect(
      ValueAxisTickTestFixtures.formatTickLabels({
        extent: { min: -0.005, max: -0.005 },
        values: [-0.007, -0.006, -0.005, -0.004, -0.003],
      }),
    ).toEqual(["-0.007", "-0.006", "-0.005", "-0.004", "-0.003"]);
  });
});
