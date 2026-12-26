import { describe, expect, it } from "vitest";
import { getQueryReads } from "$/models/DataPage/publishing/getQueryReads/getQueryReads.ts";

describe("getQueryReads", () => {
  it("reads a column containing a doubled quote", () => {
    expect(getQueryReads('SELECT "a""b" FROM "d"')).toEqual({
      kind: "columns",
      columns: ['a"b'],
      aliases: [],
    });
  });

  it.each([
    ['"c""d"', '"c""d"', 'c"d'],
    ['"X""Y"', '"x""y"', 'X"Y'],
  ])(
    "keeps the source column apart from a quoted result alias %s",
    (alias, order, name) => {
      expect(
        getQueryReads(`SELECT "a""b" AS ${alias} FROM "d" ORDER BY ${order}`),
      ).toMatchObject({
        kind: "columns",
        columns: expect.arrayContaining(['a"b']),
        aliases: [name],
        sourceColumns: ['a"b'],
      });
    },
  );

  it("keeps non-ASCII case distinct in quoted result aliases", () => {
    expect(
      getQueryReads(
        'SELECT "État""1" AS "état""1" FROM "d" ORDER BY "état""1"',
      ),
    ).toMatchObject({
      kind: "columns",
      aliases: ['état"1'],
      sourceColumns: ['État"1'],
    });
  });

  it("reads doubled quotes in USING columns", () => {
    expect(
      getQueryReads('SELECT cases FROM "d" JOIN "e" USING ("a""b")'),
    ).toEqual({
      kind: "columns",
      columns: ["cases", 'a"b'],
      aliases: [],
    });
  });

  it("keeps doubled quotes inside a string literal apart from identifiers", () => {
    expect(getQueryReads(`SELECT "a" FROM "d" WHERE note = 'a""b'`)).toEqual({
      kind: "columns",
      columns: ["a", "note"],
      aliases: [],
    });
  });

  it("keeps quoted text in SQL comments apart from identifiers", () => {
    expect(
      getQueryReads('SELECT "a""b" /* "unfinished */ FROM "d" -- "comment\n'),
    ).toEqual({
      kind: "columns",
      columns: ['a"b'],
      aliases: [],
    });
  });

  it.each(["__ava_qi_0", "__AVA_QI_0"])(
    "keeps an existing %s column distinct",
    (name) => {
      expect(getQueryReads(`SELECT "a""b", "${name}" FROM "d"`)).toEqual({
        kind: "columns",
        columns: ['a"b', name],
        aliases: [],
      });
    },
  );

  it("keeps a quoted source apart from a placeholder-like lateral alias", () => {
    expect(
      getQueryReads(
        'SELECT COUNT(*) AS "__AVA_QI_0", "a""b" FROM "d" GROUP BY "a""b" ORDER BY "__AVA_QI_0"',
      ),
    ).toMatchObject({
      kind: "columns",
      sourceColumns: ['a"b'],
    });
  });

  it.each([
    'SELECT "a""b FROM "d"',
    'SELECT a FROM "d" /* unfinished',
    `SELECT a FROM "d" WHERE note = 'unfinished`,
  ])("returns unknown for an unterminated SQL token: %s", (sqlQuery) => {
    expect(getQueryReads(sqlQuery)).toEqual({ kind: "unknown" });
  });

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
