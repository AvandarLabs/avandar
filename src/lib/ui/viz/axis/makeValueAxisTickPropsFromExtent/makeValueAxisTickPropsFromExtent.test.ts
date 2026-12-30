import { describe, expect, it } from "vitest";
import { makeValueAxisDataFromSeries } from "@/lib/ui/viz/axis/makeValueAxisDataFromSeries";
import { makeValueAxisTickPropsFromExtent } from "@/lib/ui/viz/axis/makeValueAxisTickPropsFromExtent/makeValueAxisTickPropsFromExtent";
import type { AxisStyle } from "$/models/vizs/ChartStyle.types";
import type { ValueAxisData } from "@/lib/ui/viz/axis/makeValueAxisTickPropsFromExtent/makeValueAxisTickPropsFromExtent";

function _makeTicks(
  options: Partial<ValueAxisData> & {
    axisStyle?: AxisStyle;
    locale?: string;
  },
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

describe("makeValueAxisTickPropsFromExtent: negative automatic ranges", () => {
  it("formats narrow unstacked all-negative integers as five distinct exact labels", () => {
    const expected = ["-10,004", "-10,003", "-10,002", "-10,001", "-10,000"];
    const result = _makeTicks({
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
      _formatAll({
        extent: { min: -100.04, max: -100 },
        values: [-100.04, -100.03, -100.02, -100.01, -100],
      }),
    ).toEqual(["-100.04", "-100.03", "-100.02", "-100.01", "-100"]);
  });

  it("keeps zero in the automatic upper range when series are stacked", () => {
    const axisData = makeValueAxisDataFromSeries({
      data: [{ v: -10_004 }, { v: -10_000 }],
      series: [{ key: "v", stackId: "stack" }],
    });
    expect(axisData.isStacked).toBe(true);
    const { axisProps } = makeValueAxisTickPropsFromExtent({
      ...axisData,
      axisStyle: undefined,
    });
    expect(
      [-12_000, -9_000, -6_000, -3_000, 0].map(axisProps.tickFormatter),
    ).toEqual(["-12K", "-9K", "-6K", "-3K", "0"]);
  });

  it("preserves fractional precision for a single negative fractional value", () => {
    expect(
      _formatAll({
        extent: { min: -0.005, max: -0.005 },
        values: [-0.007, -0.006, -0.005, -0.004, -0.003],
      }),
    ).toEqual(["-0.007", "-0.006", "-0.005", "-0.004", "-0.003"]);
  });
});

describe("makeValueAxisTickPropsFromExtent: typed bounds and raw data starts", () => {
  it("preserves fractional typed min and max on a wide fixed domain", () => {
    expect(
      _formatAll({
        extent: { min: 20, max: 58 },
        areValuesWhole: true,
        axisStyle: { min: 18.5, max: 60 },
        values: [18.5, 33.5, 48.5, 60],
      }),
    ).toEqual(["18.5", "33.5", "48.5", "60"]);
  });

  it("preserves a fractional typed max when min is derived", () => {
    expect(
      _formatAll({
        extent: { min: 0, max: 90 },
        areValuesWhole: true,
        axisStyle: { max: 99.5 },
        values: [0, 25, 50, 75, 99.5],
      }),
    ).toEqual(["0", "25", "50", "75", "99.5"]);
  });

  it("preserves two-decimal typed bounds on whole data", () => {
    expect(
      _formatAll({
        extent: { min: 1, max: 99 },
        areValuesWhole: true,
        axisStyle: { min: 0.25, max: 100.25 },
        values: [0.25, 25.25, 50.25, 75.25, 100.25],
      }),
    ).toEqual(["0.25", "25.25", "50.25", "75.25", "100.25"]);
  });

  it("caps decimal precision for an explicit interval starting at a non-terminating negative data min", () => {
    const result = _makeTicks({
      extent: { min: -1 / 3, max: 23 },
      axisStyle: { tickInterval: 5 },
    });
    expect(result.sampleLabels[0]).toBe("-0.33");
    expect(
      result.sampleLabels.every((label) => {
        return label.length <= 6;
      }),
    ).toBe(true);
  });

  it("never prints -0 when a small negative tick rounds to zero", () => {
    const max100 = _makeTicks({
      extent: { min: -1 / 3, max: 100 },
      axisStyle: { max: 100 },
    });
    expect(max100.axisProps.tickFormatter(-1 / 3)).toBe("-0.3");
    expect(max100.axisProps.tickFormatter(-0.01)).toBe("0");

    const max10k = _makeTicks({
      extent: { min: -1 / 3, max: 10_000 },
      axisStyle: { max: 10_000 },
    });
    expect(max10k.axisProps.tickFormatter(-1 / 3)).toBe("0");

    const pct = _makeTicks({
      extent: { min: 0, max: 1 },
      scale: "percent",
    });
    expect(pct.axisProps.tickFormatter(-0.0001)).toBe("0%");
  });

  it("preserves a short fractional data start for a typed tick interval", () => {
    const half = _makeTicks({
      extent: { min: -0.5, max: 199.5 },
      axisStyle: { tickInterval: 100 },
    });
    expect(half.axisProps.ticks?.map(half.axisProps.tickFormatter)).toEqual([
      "-0.5",
      "99.5",
      "199.5",
    ]);
    expect(half.sampleLabels).toEqual(["-0.5", "99.5", "199.5"]);

    const eighth = _makeTicks({
      extent: { min: -0.125, max: 199.875 },
      axisStyle: { tickInterval: 100 },
    });
    expect(eighth.axisProps.ticks?.map(eighth.axisProps.tickFormatter)).toEqual(
      ["-0.125", "99.875", "199.875"],
    );
  });

  it("still caps a four-decimal data start on a wide typed tick interval", () => {
    const result = _makeTicks({
      extent: { min: -0.0001, max: 99.9999 },
      axisStyle: { tickInterval: 100 },
    });
    expect(result.axisProps.ticks?.map(result.axisProps.tickFormatter)).toEqual(
      ["0", "100"],
    );
  });

  it("keeps compact labels consistent across thousands and millions with a typed minimum", () => {
    expect(
      _formatAll({
        extent: { min: 0, max: 1_234_567 },
        axisStyle: { min: 0 },
        values: [0, 350_000, 700_000, 1_050_000, 1_234_567],
      }),
    ).toEqual(["0", "350K", "700K", "1.05M", "1.235M"]);

    expect(
      _formatAll({
        extent: { min: 0, max: 1_234_567_000 },
        axisStyle: { min: 0 },
        values: [0, 350_000_000, 700_000_000, 1_050_000_000, 1_234_567_000],
      }),
    ).toEqual(["0", "350M", "700M", "1.05B", "1.235B"]);
  });

  it("keeps compact labels distinct when a derived million-scale max sits near a step", () => {
    expect(
      _formatAll({
        extent: { min: 600_000, max: 1_053_000 },
        axisStyle: { min: 600_000 },
        values: [600_000, 750_000, 900_000, 1_050_000, 1_053_000],
      }),
    ).toEqual(["600K", "750K", "900K", "1.05M", "1.053M"]);
  });

  it("keeps a typed million-scale maximum compact and exact", () => {
    expect(
      _formatAll({
        extent: { min: 0, max: 1_234_000 },
        axisStyle: { max: 1_234_000 },
        values: [0, 350_000, 700_000, 1_050_000, 1_234_000],
      }),
    ).toEqual(["0", "350K", "700K", "1.05M", "1.234M"]);
  });

  it("still uses full numbers for a narrow range at one million", () => {
    expect(
      _formatAll({
        extent: { min: 1_000_000, max: 1_000_010 },
        axisStyle: { min: 1_000_000 },
        values: [1_000_000, 1_000_003, 1_000_006, 1_000_009, 1_000_010],
      }),
    ).toEqual([
      "1,000,000",
      "1,000,003",
      "1,000,006",
      "1,000,009",
      "1,000,010",
    ]);
  });
});

describe("makeValueAxisTickPropsFromExtent: axis-level compact guards", () => {
  it.each(["zh-CN", "zh-TW"])(
    "falls back to distinct full labels in %s when compact units collide at 100M",
    (locale) => {
      const ticks = [
        100_000_000, 100_010_000, 100_020_000, 100_030_000, 100_040_000,
      ];
      const expected = [
        "100,000,000",
        "100,010,000",
        "100,020,000",
        "100,030,000",
        "100,040,000",
      ];
      const result = _makeTicks({
        extent: { min: 100_000_000, max: 100_040_000 },
        areValuesWhole: true,
        axisStyle: { min: 100_000_000 },
        locale,
      });
      expect(ticks.map(result.axisProps.tickFormatter)).toEqual(expected);
      expect(result.sampleLabels).toEqual(expected);
    },
  );

  it("falls back to distinct full labels when Indian compact units collide", () => {
    const enIn = _makeTicks({
      extent: { min: 100_000, max: 100_400 },
      areValuesWhole: true,
      axisStyle: { min: 100_000 },
      locale: "en-IN",
    });
    const lakhLabels = [100_000, 100_100, 100_200, 100_300, 100_400].map(
      enIn.axisProps.tickFormatter,
    );
    expect(new Set(lakhLabels).size).toBe(5);
    expect(enIn.sampleLabels).toEqual(lakhLabels);

    const hiIn = _makeTicks({
      extent: { min: 100_000_000_000, max: 100_040_000_000 },
      areValuesWhole: true,
      axisStyle: { min: 100_000_000_000 },
      locale: "hi-IN",
    });
    const kharabLabels = [
      100_000_000_000, 100_010_000_000, 100_020_000_000, 100_030_000_000,
      100_040_000_000,
    ].map(hiIn.axisProps.tickFormatter);
    expect(new Set(kharabLabels).size).toBe(5);
    expect(hiIn.sampleLabels).toEqual(kharabLabels);
  });

  it("keeps compact labels at 100M in en-US where M ticks stay distinct", () => {
    expect(
      _formatAll({
        extent: { min: 100_000_000, max: 100_040_000 },
        areValuesWhole: true,
        axisStyle: { min: 100_000_000 },
        locale: "en-US",
        values: [
          100_000_000, 100_010_000, 100_020_000, 100_030_000, 100_040_000,
        ],
      }),
    ).toEqual(["100M", "100.01M", "100.02M", "100.03M", "100.04M"]);
  });

  it("uses full grouped labels across the whole axis when a tiny typed bound forces full millions", () => {
    expect(
      _formatAll({
        extent: { min: 0, max: 2_000_000 },
        axisStyle: { min: 500 },
        locale: "en-US",
        values: [500, 500_500, 1_000_500, 1_500_500, 2_000_000],
      }),
    ).toEqual(["500", "500,500", "1,000,500", "1,500,500", "2,000,000"]);

    expect(
      _formatAll({
        extent: { min: -2_000_000, max: 500 },
        axisStyle: { max: 500 },
        locale: "en-US",
        values: [-2_000_000, -1_450_000, -900_000, -350_000, 500],
      }),
    ).toEqual(["-2,000,000", "-1,450,000", "-900,000", "-350,000", "500"]);
  });

  it("still shortens an unbounded axis whose nice top tick reaches 1,000", () => {
    expect(
      _formatAll({
        extent: { min: 0, max: 900 },
        locale: "en-US",
        values: [0, 250, 500, 750, 1000],
      }),
    ).toEqual(["0", "250", "500", "750", "1K"]);
  });
});
