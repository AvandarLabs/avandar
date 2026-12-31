import { describe, expect, it } from "vitest";
import { DataQuestion } from "$/models/DataPage/gadgets/DataQuestion/DataQuestion.ts";

const A = "11111111-1111-4111-8111-111111111111";
const COLUMNS = [
  { name: "report_date", dataType: "date" },
  { name: "county", dataType: "varchar" },
  { name: "cases", dataType: "bigint" },
] as const;

describe("DataQuestion", () => {
  it("adds up a column by month in time order", () => {
    expect(
      DataQuestion.toSql({
        datasetId: A,
        show: { type: "sum", columnName: "cases" },
        by: { columnName: "report_date", every: "month" },
      }),
    ).toBe(
      `SELECT CAST(date_trunc('month', "report_date") AS DATE) AS "report_date", sum("cases") AS "cases" FROM "${A}" WHERE "report_date" IS NOT NULL GROUP BY 1 ORDER BY 1`,
    );
  });

  it("puts the largest group first with ties in name order", () => {
    expect(
      DataQuestion.toSql({
        datasetId: A,
        show: { type: "rows" },
        by: { columnName: "county" },
        order: "largest",
      }),
    ).toBe(
      `SELECT "county" AS "county", count(*) AS "rows" FROM "${A}" GROUP BY 1 ORDER BY 2 DESC NULLS LAST, 1`,
    );
  });

  it("quotes identifiers containing quotes", () => {
    expect(
      DataQuestion.toSql({
        datasetId: A,
        show: { type: "sum", columnName: 'a"b' },
      }),
    ).toBe(`SELECT sum("a""b") AS "a""b" FROM "${A}"`);
  });

  it("suggests a chart over time, a ranking and a table", () => {
    expect(DataQuestion.suggest({ datasetId: A, columns: COLUMNS })).toEqual([
      {
        datasetId: A,
        show: { type: "sum", columnName: "cases" },
        by: { columnName: "report_date", every: "month" },
      },
      {
        datasetId: A,
        show: { type: "sum", columnName: "cases" },
        by: { columnName: "county" },
        order: "largest",
      },
      { datasetId: A, show: { type: "every_row" } },
    ]);
  });

  it("counts rows when there is nothing to add up", () => {
    expect(
      DataQuestion.suggest({
        datasetId: A,
        columns: [{ name: "county", dataType: "varchar" }],
      })[0],
    ).toEqual({
      datasetId: A,
      show: { type: "rows" },
      by: { columnName: "county" },
      order: "largest",
    });
  });

  it("does not add up codes and years", () => {
    expect(
      DataQuestion.suggest({
        datasetId: A,
        columns: [
          { name: "fips_code", dataType: "bigint" },
          { name: "year", dataType: "bigint" },
          { name: "county", dataType: "varchar" },
        ],
      })[0]?.show,
    ).toEqual({ type: "rows" });
  });

  it("rejects unknown fields in saved questions and nested choices", () => {
    const base = {
      datasetId: A,
      show: { type: "rows" },
      by: { columnName: "county" },
    };
    expect(
      DataQuestion.Schema.safeParse({ ...base, future: true }).success,
    ).toBe(false);
    expect(
      DataQuestion.Schema.safeParse({
        ...base,
        show: { ...base.show, future: true },
      }).success,
    ).toBe(false);
    expect(
      DataQuestion.Schema.safeParse({
        ...base,
        by: { ...base.by, future: true },
      }).success,
    ).toBe(false);
  });

  it("names the group, split, and measure output columns", () => {
    const question = DataQuestion.Schema.parse({
      datasetId: A,
      show: { type: "avg", columnName: "cases" },
      by: { columnName: "county" },
      splitBy: "district",
    });
    expect(DataQuestion.getResultColumnNames(question)).toEqual({
      group: "county",
      split: "district",
      value: "cases",
    });
  });

  it("returns no designated output names for an every-row question", () => {
    expect(
      DataQuestion.getResultColumnNames({
        datasetId: A,
        show: { type: "every_row" },
      }),
    ).toEqual({});
  });

  it("rejects median as a measure", () => {
    expect(
      DataQuestion.Schema.safeParse({
        datasetId: A,
        show: { type: "median", columnName: "cases" },
      }).success,
    ).toBe(false);
  });
});

it("suggests a total and a table for a dataset with only measures", () => {
  expect(
    DataQuestion.suggest({
      datasetId: A,
      columns: [{ name: "cost", dataType: "double" }],
    }),
  ).toEqual([
    { datasetId: A, show: { type: "sum", columnName: "cost" } },
    { datasetId: A, show: { type: "every_row" } },
  ]);
});

it("offers only a row count by the first text field and a table without a measure", () => {
  expect(
    DataQuestion.suggest({
      datasetId: A,
      columns: [
        { name: "year", dataType: "bigint" },
        { name: "updated", dataType: "date" },
        { name: "county", dataType: "varchar" },
        { name: "city", dataType: "varchar" },
      ],
    }),
  ).toEqual([
    {
      datasetId: A,
      show: { type: "rows" },
      by: { columnName: "county" },
      order: "largest",
    },
    { datasetId: A, show: { type: "every_row" } },
  ]);
});
