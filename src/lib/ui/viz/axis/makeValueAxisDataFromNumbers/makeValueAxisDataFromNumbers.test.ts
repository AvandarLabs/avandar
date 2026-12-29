import { describe, expect, it } from "vitest";
import { makeValueAxisDataFromNumbers } from "@/lib/ui/viz/axis/makeValueAxisDataFromNumbers/makeValueAxisDataFromNumbers";

describe("makeValueAxisDataFromNumbers", () => {
  it("computes fractional extent and areValuesWhole=false for decimals", () => {
    expect(makeValueAxisDataFromNumbers([0, 0.04])).toEqual({
      extent: { min: 0, max: 0.04 },
      areValuesWhole: false,
      scale: "number",
    });
  });

  it("computes whole extent and ignores non-finite values", () => {
    expect(
      makeValueAxisDataFromNumbers([
        1,
        Number.NaN,
        2,
        Number.POSITIVE_INFINITY,
        3,
      ]),
    ).toEqual({
      extent: { min: 1, max: 3 },
      areValuesWhole: true,
      scale: "number",
    });
  });

  it("returns undefined extent when given no finite numbers", () => {
    expect(makeValueAxisDataFromNumbers([])).toEqual({
      extent: undefined,
      areValuesWhole: false,
      scale: "number",
    });
    expect(
      makeValueAxisDataFromNumbers([Number.NaN, Number.NEGATIVE_INFINITY]),
    ).toEqual({
      extent: undefined,
      areValuesWhole: false,
      scale: "number",
    });
  });
});
