import { describe, expect, it } from "vitest";
import { parseColumnDistinctValuesRows } from "@/clients/queries/ColumnDistinctValues/parseColumnDistinctValuesRows/parseColumnDistinctValuesRows";

describe("parseColumnDistinctValuesRows", () => {
  it("converts bigint counts, trims values, and sets hasMore when total exceeds rows", () => {
    const result = parseColumnDistinctValuesRows([
      { value: " Clinic ", row_count: 6n, total_distinct_count: 12n },
      { value: 1, row_count: 4, total_distinct_count: 12n },
      { value: true, row_count: 2n, total_distinct_count: 12n },
    ]);

    expect(result).toEqual({
      values: [
        { value: "Clinic", count: 6 },
        { value: "1", count: 4 },
        { value: "true", count: 2 },
      ],
      totalDistinctCount: 12,
      hasMore: true,
    });
  });

  it("sets hasMore to false when all distinct values are returned", () => {
    const result = parseColumnDistinctValuesRows([
      { value: "Clinic", row_count: 6, total_distinct_count: 2 },
      { value: "Hospital", row_count: 5, total_distinct_count: 2 },
    ]);

    expect(result).toEqual({
      values: [
        { value: "Clinic", count: 6 },
        { value: "Hospital", count: 5 },
      ],
      totalDistinctCount: 2,
      hasMore: false,
    });
  });

  it("returns empty values and zero total for an empty row list", () => {
    expect(parseColumnDistinctValuesRows([])).toEqual({
      values: [],
      totalDistinctCount: 0,
      hasMore: false,
    });
  });
});
