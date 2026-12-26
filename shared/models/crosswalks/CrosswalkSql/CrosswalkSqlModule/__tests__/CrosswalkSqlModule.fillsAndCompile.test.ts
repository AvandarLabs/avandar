import { describe, expect, it } from "vitest";
import { CrosswalkSql } from "$/models/crosswalks/CrosswalkSql/CrosswalkSql.ts";
import {
  CODE_LISTS,
  ENTRY_SEX,
  LIST_129,
  LIST_MFU,
  makeColumn,
  makeColumnFill,
  makeFillSql,
} from "$/models/crosswalks/CrosswalkSql/CrosswalkSqlModule/__tests__/CrosswalkSqlModule.fixtures.ts";
import type { CrosswalkLayout } from "$/models/crosswalks/CrosswalkLayout/CrosswalkLayout.ts";
import type { CrosswalkMapping } from "$/models/crosswalks/CrosswalkMapping/CrosswalkMapping.ts";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList.ts";
import type { Dataset } from "$/models/datasets/Dataset/Dataset.ts";

describe("CrosswalkSql.toFillSql", () => {
  it("is a typed NULL for a column with no fill or an empty fill", () => {
    expect(makeFillSql(undefined, makeColumn("outbreak", "boolean"))).toBe(
      "CAST(NULL AS BOOLEAN)",
    );
    expect(makeFillSql({ kind: "empty" }, makeColumn("age", "double"))).toBe(
      "CAST(NULL AS DOUBLE)",
    );
  });

  it("casts a text column plainly and any other with TRY_CAST", () => {
    expect(
      makeFillSql(makeColumnFill("CaseNo"), makeColumn("case_id", "varchar")),
    ).toBe('CAST("CaseNo" AS VARCHAR)');
    expect(
      makeFillSql(makeColumnFill("age"), makeColumn("age", "bigint")),
    ).toBe('TRY_CAST("age" AS BIGINT)');
  });

  it("reads a date with TRY_STRPTIME", () => {
    const fill = makeColumnFill("onset_dt", {
      convert: { kind: "parse_date", format: "%m/%d/%Y" },
    });

    expect(makeFillSql(fill, makeColumn("rash_onset_date", "date"))).toBe(
      `TRY_CAST(TRY_STRPTIME(CAST("onset_dt" AS VARCHAR), '%m/%d/%Y') AS DATE)`,
    );
  });

  it("pads only a shorter digit string, never truncating", () => {
    const fill = makeColumnFill("zip", {
      convert: { kind: "pad_text", length: 5 },
    });

    expect(makeFillSql(fill, makeColumn("zip", "varchar"))).toBe(
      `TRY_CAST(CASE WHEN regexp_full_match(trim(CAST("zip" AS VARCHAR)), '[0-9]+') AND length(trim(CAST("zip" AS VARCHAR))) < 5 THEN lpad(trim(CAST("zip" AS VARCHAR)), 5, '0') ELSE trim(CAST("zip" AS VARCHAR)) END AS VARCHAR)`,
    );
  });

  it("multiplies by the factor as JavaScript writes it", () => {
    const fill = makeColumnFill("age_mo", {
      convert: { kind: "multiply", factor: 1 / 12 },
    });

    expect(makeFillSql(fill, makeColumn("age_years", "double"))).toBe(
      `TRY_CAST(TRY_CAST("age_mo" AS DOUBLE) * 0.08333333333333333 AS DOUBLE)`,
    );
  });

  it("refuses a factor that is not finite", () => {
    const fill = makeColumnFill("age_mo", {
      convert: { kind: "multiply", factor: Number.POSITIVE_INFINITY },
    });

    expect(() => {
      return makeFillSql(fill, makeColumn("age_years", "double"));
    }).toThrow("finite");
  });

  it("trims, squashes spaces, and fixes the case", () => {
    const upper = makeColumnFill("name", {
      convert: { kind: "trim_and_fix_case", letterCase: "upper" },
    });
    const keep = makeColumnFill("name", {
      convert: { kind: "trim_and_fix_case", letterCase: "keep" },
    });

    expect(makeFillSql(upper, makeColumn("name", "varchar"))).toBe(
      `TRY_CAST(upper(regexp_replace(trim(CAST("name" AS VARCHAR)), '\\s+', ' ', 'g')) AS VARCHAR)`,
    );
    expect(makeFillSql(keep, makeColumn("name", "varchar"))).toBe(
      `TRY_CAST(regexp_replace(trim(CAST("name" AS VARCHAR)), '\\s+', ' ', 'g') AS VARCHAR)`,
    );
  });

  it("decodes through the code list", () => {
    const fill = makeColumnFill("GENDER", {
      codeListId: LIST_129 as DataDictionaryCodeList.Id,
    });

    expect(makeFillSql(fill, makeColumn("sex", "varchar", ENTRY_SEX))).toBe(
      `TRY_CAST(CASE lower(trim(CAST("GENDER" AS VARCHAR))) WHEN lower(trim('1')) THEN 'Male' WHEN lower(trim('2')) THEN 'Female' WHEN lower(trim('9')) THEN 'Unknown' ELSE CAST("GENDER" AS VARCHAR) END AS VARCHAR)`,
    );
  });

  it("leaves the values unconverted when the code list is gone", () => {
    const fill = makeColumnFill("GENDER", {
      codeListId:
        "99999999-9999-4999-8999-999999999999" as DataDictionaryCodeList.Id,
    });

    expect(makeFillSql(fill, makeColumn("sex", "varchar", ENTRY_SEX))).toBe(
      'CAST("GENDER" AS VARCHAR)',
    );
  });

  it("writes a fixed value as a literal, cast unless text", () => {
    expect(
      makeFillSql(
        { kind: "constant", value: "O'Brien" },
        makeColumn("county", "varchar"),
      ),
    ).toBe(`'O''Brien'`);
    expect(
      makeFillSql(
        { kind: "constant", value: "2026" },
        makeColumn("year", "bigint"),
      ),
    ).toBe(`TRY_CAST('2026' AS BIGINT)`);
  });

  it("quotes each Combine placeholder as an identifier, even one with a space or $&, keeping its spaces", () => {
    const fill: CrosswalkMapping.Fill = {
      kind: "expression",
      sql: "concat({Case No}, '-', {$&}, { padded })",
    };

    expect(makeFillSql(fill, makeColumn("case_id", "varchar"))).toBe(
      `TRY_CAST((concat("Case No", '-', "$&", " padded ")) AS VARCHAR)`,
    );
  });
});

describe("CrosswalkSql.compile", () => {
  const CASE_ID = makeColumn("case_id", "varchar");
  const SEX = makeColumn("sex", "varchar", ENTRY_SEX);
  const KINGS: CrosswalkSql.Layout = {
    layoutId: "layout-kings" as CrosswalkLayout.Id,
    datasets: [
      { id: "dataset-k1" as Dataset.Id, name: "Kings 2026-03" },
      { id: "dataset-k2" as Dataset.Id, name: "Kings O'Brien" },
    ],
    fillsByColumnId: new Map([
      [CASE_ID.id as string, makeColumnFill("CaseNo")],
      [
        SEX.id as string,
        makeColumnFill("GENDER", {
          codeListId: LIST_129 as DataDictionaryCodeList.Id,
        }),
      ],
    ]),
  };
  const QUEENS: CrosswalkSql.Layout = {
    layoutId: "layout-queens" as CrosswalkLayout.Id,
    datasets: [{ id: "dataset-q1" as Dataset.Id, name: "Queens 2026-03" }],
    fillsByColumnId: new Map([
      [CASE_ID.id as string, makeColumnFill("case_id")],
    ]),
  };

  function _compile(
    changes: Partial<CrosswalkSql.Input> = {},
  ): CrosswalkSql.Output {
    return CrosswalkSql.compile({
      ...CODE_LISTS,
      codesOutputAs: "labels",
      sourceColumnName: "source_dataset",
      columns: [CASE_ID, SEX],
      layouts: [KINGS, QUEENS],
      ...changes,
    });
  }

  it("stacks each layout's datasets under their names, then the layouts, every output aliased", () => {
    expect(_compile({ columns: [CASE_ID] }).sql).toBe(
      [
        `SELECT CAST("__ava_source_dataset" AS VARCHAR) AS "source_dataset",`,
        `  CAST("CaseNo" AS VARCHAR) AS "case_id"`,
        `FROM (`,
        `  SELECT 'Kings 2026-03' AS "__ava_source_dataset", * FROM "dataset-k1"`,
        `  UNION ALL BY NAME`,
        `  SELECT 'Kings O''Brien' AS "__ava_source_dataset", * FROM "dataset-k2"`,
        `)`,
        `UNION ALL BY NAME`,
        `SELECT CAST("__ava_source_dataset" AS VARCHAR) AS "source_dataset",`,
        `  CAST("case_id" AS VARCHAR) AS "case_id"`,
        `FROM (`,
        `  SELECT 'Queens 2026-03' AS "__ava_source_dataset", * FROM "dataset-q1"`,
        `)`,
      ].join("\n"),
    );
  });

  it("leaves out the dataset names without a source column", () => {
    const output = _compile({
      columns: [CASE_ID],
      sourceColumnName: undefined,
      layouts: [QUEENS],
    });

    expect(output.sql).toBe(
      [
        `SELECT CAST("case_id" AS VARCHAR) AS "case_id"`,
        `FROM (`,
        `  SELECT * FROM "dataset-q1"`,
        `)`,
      ].join("\n"),
    );
    expect(output.columns).toEqual([{ name: "case_id", dataType: "varchar" }]);
  });

  it("fills a column a layout has no fill for with a typed NULL", () => {
    const sql = _compile({ layouts: [QUEENS] }).sql;

    expect(sql).toContain(`CAST(NULL AS VARCHAR) AS "sex"`);
  });

  it("keeps layouts in the given order", () => {
    const sql = _compile({ layouts: [QUEENS, KINGS] }).sql;

    expect(sql.indexOf("dataset-q1")).toBeLessThan(sql.indexOf("dataset-k1"));
  });

  it("outputs the source column first, then the columns in order", () => {
    expect(_compile().columns).toEqual([
      { name: "source_dataset", dataType: "varchar" },
      { name: "case_id", dataType: "varchar" },
      { name: "sex", dataType: "varchar" },
    ]);
  });

  it("lists every code list a translation embedded, with the primary list a second coding reconciles to", () => {
    const mfuLayout: CrosswalkSql.Layout = {
      ...QUEENS,
      fillsByColumnId: new Map([
        [
          SEX.id as string,
          makeColumnFill("sex", {
            codeListId: LIST_MFU as DataDictionaryCodeList.Id,
          }),
        ],
      ]),
    };

    expect(_compile({ layouts: [mfuLayout] }).usedCodeListIds).toEqual([
      LIST_129,
      LIST_MFU,
    ]);
    expect(_compile({ layouts: [QUEENS] }).usedCodeListIds).toEqual([]);
  });

  it("skips a layout with no dataset", () => {
    const sql = _compile({ layouts: [{ ...KINGS, datasets: [] }, QUEENS] }).sql;

    expect(sql).not.toContain("dataset-k1");
  });

  it("refuses to compile when no layout has a dataset", () => {
    expect(() => {
      return _compile({ layouts: [{ ...QUEENS, datasets: [] }] });
    }).toThrow("crosswalk-nothing-to-combine");
  });
});

describe("CrosswalkSql.toExpressionSql", () => {
  it("replaces each placeholder with the column's quoted identifier", () => {
    expect(
      CrosswalkSql.toExpressionSql(`{first name} || ' ' || {say "hi"}`),
    ).toBe(`"first name" || ' ' || "say ""hi"""`);
  });
});
