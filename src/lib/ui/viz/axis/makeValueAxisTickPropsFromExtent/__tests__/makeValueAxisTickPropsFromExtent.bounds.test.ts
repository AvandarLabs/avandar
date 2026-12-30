import { describe, expect, it } from "vitest";
import { ValueAxisTickTestFixtures } from "./ValueAxisTickTestFixtures";

describe("makeValueAxisTickPropsFromExtent: typed bounds and raw data starts", () => {
  it("preserves fractional typed min and max on a wide fixed domain", () => {
    expect(
      ValueAxisTickTestFixtures.formatTickLabels({
        extent: { min: 20, max: 58 },
        areValuesWhole: true,
        axisStyle: { min: 18.5, max: 60 },
        values: [18.5, 33.5, 48.5, 60],
      }),
    ).toEqual(["18.5", "33.5", "48.5", "60"]);
  });

  it("preserves a fractional typed max when min is derived", () => {
    expect(
      ValueAxisTickTestFixtures.formatTickLabels({
        extent: { min: 0, max: 90 },
        areValuesWhole: true,
        axisStyle: { max: 99.5 },
        values: [0, 25, 50, 75, 99.5],
      }),
    ).toEqual(["0", "25", "50", "75", "99.5"]);
  });

  it("preserves two-decimal typed bounds on whole data", () => {
    expect(
      ValueAxisTickTestFixtures.formatTickLabels({
        extent: { min: 1, max: 99 },
        areValuesWhole: true,
        axisStyle: { min: 0.25, max: 100.25 },
        values: [0.25, 25.25, 50.25, 75.25, 100.25],
      }),
    ).toEqual(["0.25", "25.25", "50.25", "75.25", "100.25"]);
  });

  it("caps decimal precision for an explicit interval starting at a non-terminating negative data min", () => {
    const result = ValueAxisTickTestFixtures.makeTickProps({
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
    const max100 = ValueAxisTickTestFixtures.makeTickProps({
      extent: { min: -1 / 3, max: 100 },
      axisStyle: { max: 100 },
    });
    expect(max100.axisProps.tickFormatter(-1 / 3)).toBe("-0.3");
    expect(max100.axisProps.tickFormatter(-0.01)).toBe("0");

    const max10k = ValueAxisTickTestFixtures.makeTickProps({
      extent: { min: -1 / 3, max: 10_000 },
      axisStyle: { max: 10_000 },
    });
    expect(max10k.axisProps.tickFormatter(-1 / 3)).toBe("0");

    const pct = ValueAxisTickTestFixtures.makeTickProps({
      extent: { min: 0, max: 1 },
      scale: "percent",
    });
    expect(pct.axisProps.tickFormatter(-0.0001)).toBe("0%");
  });

  it("preserves a short fractional data start for a typed tick interval", () => {
    const half = ValueAxisTickTestFixtures.makeTickProps({
      extent: { min: -0.5, max: 199.5 },
      axisStyle: { tickInterval: 100 },
    });
    expect(half.axisProps.ticks?.map(half.axisProps.tickFormatter)).toEqual([
      "-0.5",
      "99.5",
      "199.5",
    ]);
    expect(half.sampleLabels).toEqual(["-0.5", "99.5", "199.5"]);

    const eighth = ValueAxisTickTestFixtures.makeTickProps({
      extent: { min: -0.125, max: 199.875 },
      axisStyle: { tickInterval: 100 },
    });
    expect(eighth.axisProps.ticks?.map(eighth.axisProps.tickFormatter)).toEqual(
      ["-0.125", "99.875", "199.875"],
    );
  });

  it("still caps a four-decimal data start on a wide typed tick interval", () => {
    const result = ValueAxisTickTestFixtures.makeTickProps({
      extent: { min: -0.0001, max: 99.9999 },
      axisStyle: { tickInterval: 100 },
    });
    expect(result.axisProps.ticks?.map(result.axisProps.tickFormatter)).toEqual(
      ["0", "100"],
    );
  });

  it("keeps compact labels consistent across thousands and millions with a typed minimum", () => {
    expect(
      ValueAxisTickTestFixtures.formatTickLabels({
        extent: { min: 0, max: 1_234_567 },
        axisStyle: { min: 0 },
        values: [0, 350_000, 700_000, 1_050_000, 1_234_567],
      }),
    ).toEqual(["0", "350K", "700K", "1.05M", "1.235M"]);

    expect(
      ValueAxisTickTestFixtures.formatTickLabels({
        extent: { min: 0, max: 1_234_567_000 },
        axisStyle: { min: 0 },
        values: [0, 350_000_000, 700_000_000, 1_050_000_000, 1_234_567_000],
      }),
    ).toEqual(["0", "350M", "700M", "1.05B", "1.235B"]);
  });

  it("keeps compact labels distinct when a derived million-scale max sits near a step", () => {
    expect(
      ValueAxisTickTestFixtures.formatTickLabels({
        extent: { min: 600_000, max: 1_053_000 },
        axisStyle: { min: 600_000 },
        values: [600_000, 750_000, 900_000, 1_050_000, 1_053_000],
      }),
    ).toEqual(["600K", "750K", "900K", "1.05M", "1.053M"]);
  });

  it("keeps a typed million-scale maximum compact and exact", () => {
    expect(
      ValueAxisTickTestFixtures.formatTickLabels({
        extent: { min: 0, max: 1_234_000 },
        axisStyle: { max: 1_234_000 },
        values: [0, 350_000, 700_000, 1_050_000, 1_234_000],
      }),
    ).toEqual(["0", "350K", "700K", "1.05M", "1.234M"]);
  });

  it("still uses full numbers for a narrow range at one million", () => {
    expect(
      ValueAxisTickTestFixtures.formatTickLabels({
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
