import { describe, expect, it } from "vitest";
import { ValueAxisTickTestFixtures } from "./ValueAxisTickTestFixtures";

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
        ValueAxisTickTestFixtures.formatTickLabels({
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
        ValueAxisTickTestFixtures.formatTickLabels({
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
  ])("keeps compact ticks distinct at 100M in %s", (locale, unit) => {
    const ticks = [
      100_000_000, 100_010_000, 100_020_000, 100_030_000, 100_040_000,
    ];
    const expected = ["1", "1.0001", "1.0002", "1.0003", "1.0004"].map(
      (value) => {
        return `${value}${unit}`;
      },
    );
    const result = ValueAxisTickTestFixtures.makeTickProps({
      extent: { min: 100_000_000, max: 100_040_000 },
      areValuesWhole: true,
      axisStyle: { min: 100_000_000 },
      locale,
    });
    expect(ticks.map(result.axisProps.tickFormatter)).toEqual(expected);
    expect(result.sampleLabels).toEqual(expected);
  });

  it("keeps lakh and kharab tick labels distinct in compact notation", () => {
    const enIn = ValueAxisTickTestFixtures.makeTickProps({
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

    const hiIn = ValueAxisTickTestFixtures.makeTickProps({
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
      ValueAxisTickTestFixtures.formatTickLabels({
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
      ValueAxisTickTestFixtures.formatTickLabels({
        extent: { min: 0, max: 2_000_000 },
        axisStyle: { min: 500 },
        locale: "en-US",
        values: [500, 500_500, 1_000_500, 1_500_500, 2_000_000],
      }),
    ).toEqual(["500", "500,500", "1,000,500", "1,500,500", "2,000,000"]);

    expect(
      ValueAxisTickTestFixtures.formatTickLabels({
        extent: { min: -2_000_000, max: 500 },
        axisStyle: { max: 500 },
        locale: "en-US",
        values: [-2_000_000, -1_450_000, -900_000, -350_000, 500],
      }),
    ).toEqual(["-2,000,000", "-1,450,000", "-900,000", "-350,000", "500"]);
  });

  it("still shortens an unbounded axis whose nice top tick reaches 1,000", () => {
    expect(
      ValueAxisTickTestFixtures.formatTickLabels({
        extent: { min: 0, max: 900 },
        locale: "en-US",
        values: [0, 250, 500, 750, 1000],
      }),
    ).toEqual(["0", "250", "500", "750", "1K"]);
  });
});
