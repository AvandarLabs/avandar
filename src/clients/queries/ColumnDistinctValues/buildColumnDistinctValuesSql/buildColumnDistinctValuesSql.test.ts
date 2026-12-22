import { describe, expect, it } from "vitest";
import { buildColumnDistinctValuesSql } from "@/clients/queries/ColumnDistinctValues/buildColumnDistinctValuesSql/buildColumnDistinctValuesSql";

describe("buildColumnDistinctValuesSql", () => {
  it("trims varchar values, excludes blanks, and returns total_distinct_count", () => {
    const sql = buildColumnDistinctValuesSql({
      relation: {
        type: "table",
        tableName: "dataset_facilities",
        columnName: "facility_type",
      },
      dataType: "varchar",
      limit: 10,
    });

    expect(sql).toContain(
      "regexp_replace(\"facility_type\", '^[[:space:]]+|[[:space:]]+$', '', 'g') AS \"value\"",
    );
    expect(sql).toContain('FROM "dataset_facilities"');
    expect(sql).toContain(
      "WHERE \"facility_type\" IS NOT NULL AND regexp_replace(\"facility_type\", '^[[:space:]]+|[[:space:]]+$', '', 'g') <> ''",
    );
    expect(sql).toContain('count(*) OVER () AS "total_distinct_count"');
    expect(sql).toContain(
      'ORDER BY "row_count" DESC, CAST("value" AS VARCHAR) ASC',
    );
    expect(sql).toContain("LIMIT 10");
  });

  it("casts bigint to VARCHAR for exact decimal text while keeping double and boolean raw", () => {
    const bigintSql = buildColumnDistinctValuesSql({
      relation: { type: "table", tableName: "t", columnName: "tier" },
      dataType: "bigint",
      limit: 5,
    });
    const doubleSql = buildColumnDistinctValuesSql({
      relation: { type: "table", tableName: "t", columnName: "score" },
      dataType: "double",
      limit: 5,
    });
    const boolSql = buildColumnDistinctValuesSql({
      relation: { type: "table", tableName: "t", columnName: "active" },
      dataType: "boolean",
      limit: 5,
    });

    expect(bigintSql).toContain('CAST("tier" AS VARCHAR) AS "value"');
    expect(bigintSql).not.toContain('regexp_replace("tier"');
    expect(bigintSql).toContain('WHERE "tier" IS NOT NULL');

    expect(doubleSql).toContain('"score" AS "value"');
    expect(doubleSql).toContain('WHERE "score" IS NOT NULL');

    expect(boolSql).toContain('"active" AS "value"');
    expect(boolSql).toContain('WHERE "active" IS NOT NULL');
  });

  it("casts temporal columns to VARCHAR in SELECT", () => {
    const dateSql = buildColumnDistinctValuesSql({
      relation: { type: "table", tableName: "t", columnName: "reported_at" },
      dataType: "date",
      limit: 10,
    });

    expect(dateSql).toContain('CAST("reported_at" AS VARCHAR) AS "value"');
    expect(dateSql).toContain('WHERE "reported_at" IS NOT NULL');
  });

  it("wraps subquery relations with a normalized source alias", () => {
    const sql = buildColumnDistinctValuesSql({
      relation: {
        type: "subquery",
        sourceSql: 'SELECT "status" FROM "dataset_1" WHERE "active" = TRUE;',
        columnName: "status",
      },
      dataType: "varchar",
      limit: 10,
    });

    expect(sql).toContain(
      'FROM (SELECT "status" FROM "dataset_1" WHERE "active" = TRUE) AS "_ava_distinct_source"',
    );
  });

  it("escapes LIKE metacharacters and quotes hostile column identifiers", () => {
    const sql = buildColumnDistinctValuesSql({
      relation: {
        type: "table",
        tableName: 'bad"table',
        columnName: 'my "weird" col',
      },
      dataType: "varchar",
      limit: 10,
      search: "50%_\\x'y",
    });

    expect(sql).toContain('FROM "bad""table"');
    expect(sql).toContain(
      'regexp_replace("my ""weird"" col", \'^[[:space:]]+|[[:space:]]+$\', \'\', \'g\') AS "value"',
    );
    expect(sql).toContain(
      "AND lower(CAST(regexp_replace(\"my \"\"weird\"\" col\", '^[[:space:]]+|[[:space:]]+$', '', 'g') AS VARCHAR)) LIKE lower('%50\\%\\_\\\\x''y%') ESCAPE '\\'",
    );
  });

  it("clamps non-positive or fractional limits to an integer >= 1", () => {
    const zeroLimit = buildColumnDistinctValuesSql({
      relation: { type: "table", tableName: "t", columnName: "a" },
      dataType: "varchar",
      limit: 0,
    });
    const fractionalLimit = buildColumnDistinctValuesSql({
      relation: { type: "table", tableName: "t", columnName: "a" },
      dataType: "varchar",
      limit: 4.9,
    });

    expect(zeroLimit).toContain("LIMIT 1");
    expect(fractionalLimit).toContain("LIMIT 4");
  });
});
