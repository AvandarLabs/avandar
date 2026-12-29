import { describe, expect, it } from "vitest";
import { areSeriesValuesWhole } from "@/lib/ui/viz/axis/areSeriesValuesWhole/areSeriesValuesWhole";

const SERIES = [{ key: "v" }, { key: "w" }];

describe("areSeriesValuesWhole", () => {
  it("is true when every number in every series is whole", () => {
    const data = [
      { v: 1, w: 24 },
      { v: 0, w: -3 },
    ];
    expect(areSeriesValuesWhole({ data, series: SERIES })).toBe(true);
  });

  it("is false when one series holds a fraction", () => {
    const data = [
      { v: 1, w: 24 },
      { v: 2, w: 0.5 },
    ];
    expect(areSeriesValuesWhole({ data, series: SERIES })).toBe(false);
  });

  it("reads bigints and numeric text as numbers", () => {
    expect(
      areSeriesValuesWhole({ data: [{ v: 3n, w: "4" }], series: SERIES }),
    ).toBe(true);
    expect(
      areSeriesValuesWhole({ data: [{ v: 3n, w: "4.5" }], series: SERIES }),
    ).toBe(false);
  });

  it("ignores cells that are not numbers", () => {
    const data = [
      { v: null, w: 2 },
      { v: "n/a", w: Number.NaN },
    ];
    expect(areSeriesValuesWhole({ data, series: SERIES })).toBe(true);
  });

  it("is false when the series hold no numbers", () => {
    expect(
      areSeriesValuesWhole({ data: [{ v: null, w: "n/a" }], series: SERIES }),
    ).toBe(false);
    expect(areSeriesValuesWhole({ data: [], series: SERIES })).toBe(false);
  });
});
