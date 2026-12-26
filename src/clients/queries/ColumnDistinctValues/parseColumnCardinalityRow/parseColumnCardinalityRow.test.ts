import { describe, expect, it } from "vitest";
import { parseColumnCardinalityRow } from "@/clients/queries/ColumnDistinctValues/parseColumnCardinalityRow/parseColumnCardinalityRow";

describe("parseColumnCardinalityRow", () => {
  it("maps distinct_0..distinct_n bigint and number values to source column names", () => {
    const counts = parseColumnCardinalityRow({
      row: { distinct_0: 1n, distinct_1: 4 },
      columnNames: ["country", "facility_type"],
    });

    expect(counts).toEqual({ country: 1, facility_type: 4 });
  });

  it("keeps the count of a column named __proto__ as its own entry", () => {
    const counts = parseColumnCardinalityRow({
      row: { distinct_0: 2n, distinct_1: 50n },
      columnNames: ["__proto__", "name"],
    });

    expect(Object.entries(counts)).toEqual([
      ["__proto__", 2],
      ["name", 50],
    ]);
  });

  it("returns an empty object when row is undefined", () => {
    expect(
      parseColumnCardinalityRow({
        row: undefined,
        columnNames: ["country"],
      }),
    ).toEqual({});
  });
});
