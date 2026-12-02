import { describe, expect, it } from "vitest";
import { ColumnConversion } from "$/models/dataDictionaries/ColumnConversion/ColumnConversion.ts";
import {
  makeConversion,
  makePair,
  SES_PAIRS,
  SEX_PAIRS,
} from "$/models/dataDictionaries/ColumnConversion/ColumnConversionModule/__tests__/ColumnConversionModule.fixtures.ts";

describe("ColumnConversion.toCaseSql", () => {
  it("decodes over a key both sides normalize the same way, keeping the rest as text", () => {
    expect(
      ColumnConversion.toCaseSql({
        valueSql: '"GENDER"',
        conversion: makeConversion(),
      }),
    ).toBe(
      `CASE lower(trim(CAST("GENDER" AS VARCHAR))) WHEN lower(trim('1')) THEN 'Male' WHEN lower(trim('2')) THEN 'Female' WHEN lower(trim('9')) THEN 'Unknown' ELSE CAST("GENDER" AS VARCHAR) END`,
    );
  });

  it("casts integer codes to BIGINT", () => {
    const sql = ColumnConversion.toCaseSql({
      valueSql: '"sex"',
      conversion: makeConversion({
        direction: "encode",
        pairs: [SEX_PAIRS[0]!],
        outputDataType: "bigint",
      }),
    });

    expect(sql).toBe(
      `TRY_CAST(CASE lower(trim(CAST("sex" AS VARCHAR))) WHEN lower(trim('Male')) THEN '1' WHEN lower(trim('M')) THEN '1' WHEN lower(trim('man')) THEN '1' ELSE CAST("sex" AS VARCHAR) END AS BIGINT)`,
    );
  });

  it("casts an ordered list to an ENUM of its labels, then the kept values", () => {
    const sql = ColumnConversion.toCaseSql({
      valueSql: '"SES"',
      conversion: makeConversion({
        pairs: [makePair("1", "Low"), makePair("2", "High")],
        isOrdered: true,
      }),
      keptValues: ["7", "Low"],
    });

    expect(sql).toBe(
      `CAST(CASE lower(trim(CAST("SES" AS VARCHAR))) WHEN lower(trim('1')) THEN 'Low' WHEN lower(trim('2')) THEN 'High' ELSE CAST("SES" AS VARCHAR) END AS ENUM('Low', 'High', '7'))`,
    );
  });

  it("leaves an ordered list as text without its kept values", () => {
    const sql = ColumnConversion.toCaseSql({
      valueSql: '"SES"',
      conversion: makeConversion({ pairs: SES_PAIRS, isOrdered: true }),
    });

    expect(sql).not.toContain("ENUM");
  });

  it("leaves an ordered list as text when a kept value holds a NUL character", () => {
    const sql = ColumnConversion.toCaseSql({
      valueSql: '"SES"',
      conversion: makeConversion({ pairs: SES_PAIRS, isOrdered: true }),
      keptValues: ["7", `a${String.fromCharCode(0)}b`],
    });

    expect(sql).not.toContain("ENUM");
  });

  it("leaves an ordered list as text past 1,000 kept values", () => {
    const toSql = (count: number): string => {
      return ColumnConversion.toCaseSql({
        valueSql: '"SES"',
        conversion: makeConversion({ pairs: SES_PAIRS, isOrdered: true }),
        keptValues: Array.from({ length: count }, (_, index) => {
          return `v${index}`;
        }),
      });
    };

    expect(toSql(1000)).toContain("ENUM");
    expect(toSql(1001)).not.toContain("ENUM");
  });

  it("keeps every value as text when nothing can match", () => {
    expect(
      ColumnConversion.toCaseSql({
        valueSql: '"GENDER"',
        conversion: makeConversion({ pairs: [makePair("1", "")] }),
      }),
    ).toBe(`CAST("GENDER" AS VARCHAR)`);
  });

  it("quotes hostile labels as data", () => {
    const sql = ColumnConversion.toCaseSql({
      valueSql: '"v"',
      conversion: makeConversion({
        pairs: [
          makePair("1", "O'Brien"),
          makePair("2", "$& $` $' $$ $excludeClause$"),
          makePair("3", "x' ) ; DROP TABLE raw; --"),
          makePair("4", "two\nlines"),
        ],
      }),
    });

    expect(sql).toContain(`THEN 'O''Brien'`);
    expect(sql).toContain(`THEN '$& $\` $'' $$ $excludeClause$'`);
    expect(sql).toContain(`THEN 'x'' ) ; DROP TABLE raw; --'`);
    expect(sql).toContain(`THEN 'two\nlines'`);
  });
});

describe("ColumnConversion.toKeptValuesSql", () => {
  it("selects the values kept beside an ordered list's labels, sorted, one past the ENUM cap", () => {
    const sql = ColumnConversion.toKeptValuesSql({
      relationSql: '"raw"',
      valueSql: '"SES"',
      conversion: makeConversion({
        pairs: [makePair("1", "Low"), makePair("2", "High")],
        isOrdered: true,
      }),
    });

    expect(sql).toBe(
      `SELECT DISTINCT kept_value FROM (SELECT CASE lower(trim(CAST("SES" AS VARCHAR))) WHEN lower(trim('1')) THEN 'Low' WHEN lower(trim('2')) THEN 'High' ELSE CAST("SES" AS VARCHAR) END AS kept_value FROM "raw") WHERE kept_value IS NOT NULL AND kept_value NOT IN ('Low', 'High') ORDER BY kept_value LIMIT 1001`,
    );
  });
});

describe("ColumnConversion.toUnmatchedValuesSql", () => {
  it("counts the stored values no pair matches, most rows first", () => {
    const sql = ColumnConversion.toUnmatchedValuesSql({
      relationSql: '"raw"',
      valueSql: '"GENDER"',
      conversion: makeConversion(),
      limit: 50,
    });

    expect(sql).toBe(
      `SELECT CAST("GENDER" AS VARCHAR) AS "value", count(*) AS "rows" FROM "raw" WHERE "GENDER" IS NOT NULL AND lower(trim(CAST("GENDER" AS VARCHAR))) NOT IN (lower(trim('1')), lower(trim('2')), lower(trim('9'))) GROUP BY 1 ORDER BY "rows" DESC, "value" LIMIT 50`,
    );
  });

  it("ignores overrides, so a resolved value is still listed", () => {
    const sql = ColumnConversion.toUnmatchedValuesSql({
      relationSql: '"raw"',
      valueSql: '"GENDER"',
      conversion: makeConversion({
        overrides: [{ value: "7", action: "empty" }],
      }),
      limit: 50,
    });

    expect(sql).not.toContain("'7'");
  });

  it("counts every stored value when nothing can match", () => {
    const sql = ColumnConversion.toUnmatchedValuesSql({
      relationSql: '"raw"',
      valueSql: '"GENDER"',
      conversion: makeConversion({ pairs: [] }),
      limit: 10,
    });

    expect(sql).not.toContain("NOT IN");
  });

  it.each([0, -1, 0.5])("refuses a limit of %s", (limit) => {
    expect(() => {
      return ColumnConversion.toUnmatchedValuesSql({
        relationSql: '"raw"',
        valueSql: '"GENDER"',
        conversion: makeConversion(),
        limit,
      });
    }).toThrow("positive integer");
  });
});
