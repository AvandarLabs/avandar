import { describe, expect, it } from "vitest";
import { GadgetSql } from "$/models/DataPage/gadgets/GadgetSql/GadgetSql.ts";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";

describe("GadgetSql", () => {
  it.each([
    [
      "a join",
      `SELECT a."county" FROM "${A}" a JOIN "${B}" b USING ("county")`,
      [A, B],
    ],
    [
      "a shared table expression",
      `WITH m AS (SELECT * FROM "${A}") SELECT * FROM m`,
      [A],
    ],
    [
      "SQL only DuckDB understands",
      `SELECT "county", count(*) FROM "${A}" GROUP BY ALL`,
      [A],
    ],
    [
      "an id inside a text value",
      `SELECT * FROM "${A}" WHERE "note" = '${B}'`,
      [A],
    ],
  ])("finds the datasets of %s", (_name, sql, expected) => {
    expect(GadgetSql.getSources(sql).datasetIds).toEqual(expected);
  });

  it.each([
    ["untagged", `$$text "${B}"$$`],
    ["tagged", `$note$text "${B}"$note$`],
  ])("ignores ids in %s dollar-quoted text", (_name, literal) => {
    expect(
      GadgetSql.getSources(`SELECT ${literal} FROM "${A}"`).datasetIds,
    ).toEqual([A]);
  });

  it("ignores comments and deduplicates case types and datasets", () => {
    const sql = `SELECT * FROM "${A.toUpperCase()}" JOIN "concept_${B.toUpperCase()}" c ON true
      JOIN "${A}" d ON true -- "${B}"
      /* "concept_${A}" */ WHERE 'escaped '' "${B}"' = 'x'`;
    expect(GadgetSql.getSources(sql)).toEqual({
      datasetIds: [A],
      caseTypeIds: [B],
    });
  });

  it("uses all columns for a dataset with no supplied fields", () => {
    expect(
      GadgetSql.getDatasetNeeds({
        sql: `SELECT "COUNTY" FROM "${A}" JOIN "${B}" ON true`,
        fields: { datasets: { [A]: ["county"] }, caseTypes: {} },
      }),
    ).toEqual([
      { datasetId: A, columns: ["county"] },
      { datasetId: B, columns: "all" },
    ]);
  });

  it("rejects qualified nested sources and multiple statements", () => {
    expect(
      GadgetSql.canFilterSourceRows(
        `SELECT * FROM (SELECT * FROM main."${A}") x`,
      ),
    ).toBe(false);
    expect(
      GadgetSql.canFilterSourceRows(
        `SELECT * FROM "${A}"; SELECT * FROM "${B}"`,
      ),
    ).toBe(false);
  });

  it("gives each dataset only the columns it has", () => {
    expect(
      GadgetSql.getDatasetNeeds({
        sql: `SELECT a."county", sum(b."beds") FROM "${A}" a JOIN "${B}" b ON a."county" = b."county" GROUP BY 1`,
        fields: {
          datasets: { [A]: ["county", "cases"], [B]: ["county", "beds"] },
          caseTypes: {},
        },
      }),
    ).toEqual([
      { datasetId: A, columns: ["county"] },
      { datasetId: B, columns: ["county", "beds"] },
    ]);
  });

  it("does not take a name the query gives to its own result for a column", () => {
    expect(
      GadgetSql.getDatasetNeeds({
        sql: `SELECT "county", count(*) AS "n" FROM "${A}" GROUP BY 1 ORDER BY "n" DESC`,
        fields: { datasets: { [A]: ["county", "cases"] }, caseTypes: {} },
      }),
    ).toEqual([{ datasetId: A, columns: ["county"] }]);
  });

  it("does not need a column only because a result has its name", () => {
    expect(
      GadgetSql.getDatasetNeeds({
        sql: `SELECT "county" AS "cases" FROM "${A}" ORDER BY "cases"`,
        fields: { datasets: { [A]: ["county", "cases"] }, caseTypes: {} },
      }),
    ).toEqual([{ datasetId: A, columns: ["county"] }]);
  });

  it.each([
    ["only counts rows", `SELECT count(*) AS "n" FROM "${A}"`],
    ["names a column that is gone", `SELECT sum("deaths") AS "n" FROM "${A}"`],
  ])("names no column when the query %s", (_name, sql) => {
    const fields = { datasets: { [A]: ["county"] }, caseTypes: {} };
    expect(GadgetSql.getDatasetNeeds({ sql, fields })).toEqual([
      { datasetId: A, columns: [] },
    ]);
  });

  it("needs every column when the query selects all or cannot be parsed", () => {
    const fields = { datasets: { [A]: ["county"] }, caseTypes: {} };
    [
      `SELECT * FROM "${A}"`,
      `SELECT "county", count(*) FROM "${A}" GROUP BY ALL`,
    ].forEach((sql) => {
      expect(GadgetSql.getDatasetNeeds({ sql, fields })).toEqual([
        { datasetId: A, columns: "all" },
      ]);
    });
  });

  it("cannot filter source rows of a table written with its schema", () => {
    expect(GadgetSql.canFilterSourceRows(`SELECT * FROM "${A}"`)).toBe(true);
    expect(GadgetSql.canFilterSourceRows(`SELECT * FROM main."${A}"`)).toBe(
      false,
    );
    expect(
      GadgetSql.canFilterSourceRows(`SELECT * EXCLUDE ("x") FROM "${A}"`),
    ).toBe(false);
  });

  it("cannot filter source rows where the query has its own copy of a dataset", () => {
    expect(
      GadgetSql.canFilterSourceRows(
        `WITH "${A.toUpperCase()}" AS (SELECT * FROM "${A}") SELECT * FROM "${A}"`,
      ),
    ).toBe(false);
    expect(
      GadgetSql.canFilterSourceRows(
        `SELECT * FROM (WITH "${A}" AS (SELECT * FROM "${A}") SELECT * FROM "${A}") t`,
      ),
    ).toBe(true);
  });

  it("cannot filter source rows of a parenthesised query with its own WITH", () => {
    expect(
      GadgetSql.canFilterSourceRows(
        `(WITH m AS (SELECT * FROM "${A}") SELECT * FROM m)`,
      ),
    ).toBe(false);
    expect(
      GadgetSql.canFilterSourceRows(`(SELECT * FROM "${A}") ORDER BY 1`),
    ).toBe(true);
  });

  it.each([
    ["a quoted name", `SELECT 1 AS "a;b"`],
    ["a block comment", `SELECT 1 /* a; b */ AS x`],
    ["a dollar-quoted text", `SELECT $$a; -- b$$ AS x`],
    ["a text with escapes", `SELECT E'a\\'; b' AS x`],
  ])("does not split a statement at a ; inside %s", (_name, statement) => {
    expect(GadgetSql.splitLastStatement(`SELECT 0; ${statement};`)).toEqual({
      earlierStatements: "SELECT 0;",
      lastStatement: statement,
    });
  });

  it("splits a long run of blanks inside a statement without slowing down", () => {
    const statement = `SELECT 1 /* ${"x".repeat(100_000)} */ AS n`;
    const startedAt = performance.now();

    const { lastStatement } = GadgetSql.splitLastStatement(statement);

    expect(performance.now() - startedAt).toBeLessThan(1_000);
    expect(lastStatement).toBe(statement);
  });

  it("splits off no earlier statement, trailing ; or comment", () => {
    expect(GadgetSql.splitLastStatement("SELECT 1 ; -- done\n")).toEqual({
      earlierStatements: "",
      lastStatement: "SELECT 1",
    });
  });
});
