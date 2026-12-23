import { describe, expect, it } from "vitest";
import {
  buildColumnCardinalitySql,
  MAX_CARDINALITY_COLUMNS,
} from "@/clients/queries/ColumnDistinctValues/buildColumnCardinalitySql/buildColumnCardinalitySql";
import { buildTrimmedTextSql } from "@/lib/sql/buildTrimmedTextSql/buildTrimmedTextSql";

describe("buildColumnCardinalitySql", () => {
  it("emits non-blank distinct counts for each column on a table relation", () => {
    const sql = buildColumnCardinalitySql({
      relation: { type: "table", tableName: "dataset_1" },
      columns: [
        { index: 0, columnName: "country" },
        { index: 1, columnName: 'my "col"' },
      ],
    });

    expect(sql).toContain(
      `count(DISTINCT NULLIF(${buildTrimmedTextSql('CAST("country" AS VARCHAR)')}, '')) AS "distinct_0"`,
    );
    expect(sql).toContain(
      `count(DISTINCT NULLIF(${buildTrimmedTextSql('CAST("my ""col""" AS VARCHAR)')}, '')) AS "distinct_1"`,
    );
    expect(sql).toContain('FROM "dataset_1"');
  });

  it("wraps subquery relations with a normalized source alias", () => {
    const sql = buildColumnCardinalitySql({
      relation: {
        type: "subquery",
        sourceSql: 'SELECT "a" FROM "dataset_1";',
      },
      columns: [{ index: 0, columnName: "a" }],
    });

    expect(sql).toContain(
      'FROM (SELECT "a" FROM "dataset_1") AS "_ava_cardinality_source"',
    );
  });

  it("caps projected columns at MAX_CARDINALITY_COLUMNS", () => {
    const columns = Array.from(
      { length: MAX_CARDINALITY_COLUMNS + 10 },
      (_, index) => {
        return { index, columnName: `col_${index}` };
      },
    );

    const sql = buildColumnCardinalitySql({
      relation: { type: "table", tableName: "wide_table" },
      columns,
    });

    expect(sql).toContain(`AS "distinct_${MAX_CARDINALITY_COLUMNS - 1}"`);
    expect(sql).not.toContain(`AS "distinct_${MAX_CARDINALITY_COLUMNS}"`);
  });
});
