/** Labels reflect the selected measure and time grouping. */
import { describe, expect, it } from "vitest";
import { describeDataQuestion } from "./describeDataQuestion";
import type { DataQuestion } from "$/models/DataPage/gadgets/DataQuestion/DataQuestion";

const base = {
  datasetId: "a",
  show: { type: "sum", columnName: "Cases" },
} satisfies DataQuestion.T;
describe("describeDataQuestion", () => {
  it.each([
    ["avg", "Average Cases"],
    ["max", "Highest Cases"],
    ["min", "Lowest Cases"],
  ] as const)("names %s with and without grouping", (type, name) => {
    expect(
      describeDataQuestion({ ...base, show: { type, columnName: "Cases" } }),
    ).toBe(name);
    expect(
      describeDataQuestion({
        ...base,
        show: { type, columnName: "Cases" },
        by: { columnName: "County" },
        order: "largest",
      }),
    ).toBe(`${name} by County, largest first`);
  });
  it.each(["day", "week", "month", "quarter", "year"] as const)(
    "names the %s bucket",
    (every) => {
      expect(
        describeDataQuestion({ ...base, by: { columnName: "Date", every } }),
      ).toBe(`Cases by ${every}`);
      expect(
        describeDataQuestion({
          ...base,
          show: { type: "avg", columnName: "Cases" },
          by: { columnName: "Date", every },
        }),
      ).toBe(`Average Cases by ${every}`);
    },
  );
  it("preserves existing totals and row rankings", () => {
    expect(describeDataQuestion(base)).toBe("Total Cases");
    expect(
      describeDataQuestion({
        datasetId: "a",
        show: { type: "rows" },
        by: { columnName: "County" },
        order: "largest",
      }),
    ).toBe("How many rows, by County");
  });
});
