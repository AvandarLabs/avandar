import { describe, expect, it } from "vitest";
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

describe("makeValueAxisTickPropsFromExtent: compact precision by locale", () => {
  it.each([
    {
      locale: "zh-Hans",
      min: 0,
      max: 150_000_000,
      values: [0, 40_000_000, 80_000_000, 120_000_000, 160_000_000],
      expected: ["0", "4,000万", "8,000万", "1.2亿", "1.6亿"],
    },
    {
      locale: "zh-Hans",
      min: 0,
      max: 48_860,
      values: [0, 15_000, 30_000, 45_000, 60_000],
      expected: ["0", "1.5万", "3万", "4.5万", "6万"],
    },
    {
      locale: "zh-Hans",
      min: 0,
      max: 132_571_112,
      values: [0, 35_000_000, 70_000_000, 105_000_000, 140_000_000],
      expected: ["0", "3,500万", "7,000万", "1.05亿", "1.4亿"],
    },
    {
      locale: "ja-JP",
      min: 0,
      max: 100_000,
      values: [0, 25_000, 50_000, 75_000, 100_000],
      expected: ["0", "2.5万", "5万", "7.5万", "10万"],
    },
    {
      locale: "en-IN",
      min: 0,
      max: 180_585,
      values: [0, 50_000, 100_000, 150_000, 200_000],
      expected: ["0", "50K", "1L", "1.5L", "2L"],
    },
    {
      locale: "en-IN",
      min: -230_407,
      max: 2_155_309,
      values: [-750_000, 0, 750_000, 1_500_000, 2_250_000],
      expected: ["-7.5L", "0", "7.5L", "15L", "22.5L"],
    },
    {
      locale: "en-US",
      min: 0,
      max: 150_000_000,
      values: [0, 40_000_000, 80_000_000, 120_000_000, 160_000_000],
      expected: ["0", "40M", "80M", "120M", "160M"],
    },
  ])(
    "shows $expected for $locale data from $min to $max with automatic bounds",
    ({ locale, min, max, values, expected }) => {
      expect(
        _formatAll({
          extent: { min, max },
          areValuesWhole: true,
          locale,
          values,
        }),
      ).toEqual(expected);
    },
  );

  it.each([
    {
      locale: "zh-CN",
      min: 99_940_000,
      max: 100_010_000,
      values: [99_940_000, 99_960_000, 99_980_000, 100_000_000, 100_010_000],
      expected: ["9,994万", "9,996万", "9,998万", "1亿", "1.0001亿"],
    },
    {
      locale: "zh-Hans",
      min: 0,
      max: 4_015,
      values: [0, 1_500, 3_000, 4_015],
      expected: ["0", "1,500", "3,000", "4,015"],
    },
    {
      locale: "zh-Hans",
      min: 10_000,
      max: 10_010,
      values: [10_000, 10_003, 10_006, 10_009, 10_010],
      expected: ["10,000", "10,003", "10,006", "10,009", "10,010"],
    },
    {
      locale: "de-DE",
      min: 0,
      max: 4_015,
      values: [0, 1_500, 3_000, 4_015],
      expected: ["0", "1.500", "3.000", "4.015"],
    },
    {
      locale: "en-US",
      min: 0,
      max: 1_234_567,
      values: [0, 350_000, 700_000, 1_050_000, 1_234_567],
      expected: ["0", "350K", "700K", "1.05M", "1.235M"],
    },
    {
      locale: "en-US",
      min: 500,
      max: 2_000_000,
      values: [500, 500_500, 1_000_500, 1_500_500, 2_000_000],
      expected: ["500", "500,500", "1,000,500", "1,500,500", "2,000,000"],
    },
  ])(
    "shows $expected for $locale data up to $max with a typed minimum of $min",
    ({ locale, min, max, values, expected }) => {
      expect(
        _formatAll({
          extent: { min: 0, max },
          areValuesWhole: true,
          axisStyle: { min },
          locale,
          values,
        }),
      ).toEqual(expected);
    },
  );
});

describe("makeValueAxisTickPropsFromExtent: axis-level compact guards", () => {
  it.each([
    ["zh-CN", "亿"],
    ["zh-TW", "億"],
  ])(
    "keeps compact ticks distinct at 100M in %s",
    (locale, unit) => {
      const ticks = [
        100_000_000, 100_010_000, 100_020_000, 100_030_000, 100_040_000,
      ];
      const expected = [
        "1",
        "1.0001",
        "1.0002",
        "1.0003",
        "1.0004",
      ].map((value) => {
        return `${value}${unit}`;
      });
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

  it("keeps lakh and kharab tick labels distinct in compact notation", () => {
    const enIn = _makeTicks({
      extent: { min: 100_000, max: 100_400 },
      areValuesWhole: true,
      axisStyle: { min: 100_000 },
      locale: "en-IN",
    });
    const lakhLabels = [100_000, 100_100, 100_200, 100_300, 100_400].map(
      enIn.axisProps.tickFormatter,
    );
    expect(lakhLabels).toEqual(["1L", "1.001L", "1.002L", "1.003L", "1.004L"]);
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
    expect(kharabLabels).toEqual([
      "1\u00a0ख॰",
      "1.0001\u00a0ख॰",
      "1.0002\u00a0ख॰",
      "1.0003\u00a0ख॰",
      "1.0004\u00a0ख॰",
    ]);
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
