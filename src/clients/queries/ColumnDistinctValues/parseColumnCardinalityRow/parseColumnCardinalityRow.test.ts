import { describe, expect, it } from "vitest";
import { uuid } from "$/lib/uuid";
import { parseColumnCardinalityRow } from "@/clients/queries/ColumnDistinctValues/parseColumnCardinalityRow/parseColumnCardinalityRow";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";

describe("parseColumnCardinalityRow", () => {
  it("maps distinct_0..distinct_n bigint and number values to column ids", () => {
    const firstId = uuid<QueryColumn.Id>();
    const secondId = uuid<QueryColumn.Id>();

    const counts = parseColumnCardinalityRow({
      row: { distinct_0: 1n, distinct_1: 4 },
      columnIds: [firstId, secondId],
    });

    expect(counts.get(firstId)).toBe(1);
    expect(counts.get(secondId)).toBe(4);
    expect(counts.size).toBe(2);
  });

  it("returns an empty map when row is undefined", () => {
    const columnId = uuid<QueryColumn.Id>();

    expect(
      parseColumnCardinalityRow({ row: undefined, columnIds: [columnId] }).size,
    ).toBe(0);
  });
});
