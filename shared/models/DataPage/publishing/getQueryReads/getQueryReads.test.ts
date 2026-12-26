import { describe, expect, it } from "vitest";
import { getQueryReads } from "$/models/DataPage/publishing/getQueryReads/getQueryReads.ts";

describe("getQueryReads", () => {
  it.each([
    ["SELECT *", `SELECT * FROM "d"`],
    ["a table's star", `SELECT t.* FROM "d" t`],
    [
      "a star in a CTE",
      `WITH base AS (SELECT * FROM "d") SELECT county FROM base`,
    ],
  ])("reads every column for %s", (_name, sqlQuery) => {
    expect(getQueryReads(sqlQuery)).toEqual({ kind: "all" });
  });

  it.each([
    [
      "DuckDB's GROUP BY ALL",
      `SELECT strftime(onset, '%Y-%m') AS m, COUNT(*) AS n FROM "d" GROUP BY ALL`,
    ],
    [
      "QUALIFY",
      `SELECT county FROM "d" QUALIFY row_number() OVER (PARTITION BY county ORDER BY onset) = 1`,
    ],
    ["EXCLUDE", `SELECT * EXCLUDE (notes) FROM "d"`],
    ["NATURAL JOIN", `SELECT cases FROM "d" NATURAL JOIN "e"`],
    ["no query at all", "not a query"],
  ])("cannot tell for %s", (_name, sqlQuery) => {
    expect(getQueryReads(sqlQuery)).toEqual({ kind: "unknown" });
  });

  it("counts no column for COUNT(*) and keeps its name apart", () => {
    expect(getQueryReads(`SELECT COUNT(*) AS n FROM "d"`)).toEqual({
      kind: "columns",
      columns: [],
      aliases: ["n"],
    });
  });

  it("lists the columns of every table in a join", () => {
    const reads = getQueryReads(
      `SELECT a.county, b.pop FROM "d" a JOIN "e" b ON a.county = b.name`,
    );

    expect(reads).toMatchObject({ kind: "columns" });
    expect(new Set(reads.kind === "columns" ? reads.columns : [])).toEqual(
      new Set(["county", "pop", "name"]),
    );
  });

  it("lists the columns two tables are joined by with USING", () => {
    expect(
      getQueryReads(`SELECT cases FROM "d" JOIN "e" USING (fips, "Year Of")`),
    ).toEqual({
      kind: "columns",
      columns: ["cases", "fips", "Year Of"],
      aliases: [],
    });
  });

  it("names the columns a WITH gives to its result as aliases", () => {
    const reads = getQueryReads(
      `WITH totals(place, n) AS (SELECT county, COUNT(*) FROM "d" AS source GROUP BY 1)
       SELECT place, n FROM totals AS result_table`,
    );

    expect(reads).toMatchObject({
      kind: "columns",
      columns: expect.arrayContaining(["county"]),
      aliases: ["place", "n"],
      sourceColumns: ["county"],
    });
  });

  it.each([
    ["a table", `SELECT gone FROM "d" AS gone`],
    [
      "a derived table",
      `SELECT gone FROM (SELECT gone FROM "d" AS source) AS gone`,
    ],
    [
      "a CTE",
      `WITH data AS (SELECT gone FROM "d" AS gone)
       SELECT gone FROM data AS source`,
    ],
  ])("keeps relation names out of result aliases for %s", (_name, sqlQuery) => {
    expect(getQueryReads(sqlQuery)).toEqual({
      kind: "columns",
      columns: ["gone"],
      aliases: [],
    });
  });

  it("lists result aliases from a derived table's SELECT", () => {
    expect(
      getQueryReads(
        `SELECT place FROM (SELECT county AS place FROM "d" AS source) AS result_table`,
      ),
    ).toEqual({
      kind: "columns",
      columns: ["place", "county"],
      aliases: ["place"],
      sourceColumns: ["county"],
    });
  });

  it("lists result aliases from outer and scalar SELECTs", () => {
    expect(
      getQueryReads(
        `SELECT (SELECT COUNT(*) AS n FROM "d" AS source) AS total
         FROM "e" AS result_table`,
      ),
    ).toEqual({
      kind: "columns",
      columns: [],
      aliases: ["total", "n"],
    });
  });

  it("lists result aliases from each SELECT in a UNION", () => {
    expect(
      getQueryReads(
        `SELECT county AS place FROM "d" AS source
         UNION ALL SELECT pop AS population FROM "e" AS other_source`,
      ),
    ).toEqual({
      kind: "columns",
      columns: ["county", "pop"],
      aliases: ["place", "population"],
    });
  });

  it("keeps a column name with colons whole", () => {
    expect(getQueryReads(`SELECT "week::county" FROM "d"`)).toEqual({
      kind: "columns",
      columns: ["week::county"],
      aliases: [],
    });
  });

  it("names a result that is only used to sort as an alias", () => {
    const reads = getQueryReads(
      `SELECT county, COUNT(*) AS n FROM "d" GROUP BY county ORDER BY n DESC`,
    );

    expect(reads).toMatchObject({ kind: "columns", aliases: ["n"] });
  });
});
