/** When moving the filter before the chart's SQL preserves its result. */
import { describe, expect, it } from "vitest";
import { isSameAsFilteringResult } from "./isSameAsFilteringResult";

const A = '"11111111-1111-4111-8111-111111111111"';

describe("isSameAsFilteringResult", () => {
  it.each([
    [`SELECT county FROM ${A}`, "county"],
    [`SELECT county AS place, sum(cases) FROM ${A} GROUP BY county`, "place"],
    [`SELECT county AS place, sum(cases) FROM ${A} GROUP BY 1`, "place"],
    [`SELECT county AS place, sum(cases) FROM ${A} GROUP BY place`, "place"],
    [`SELECT DISTINCT county FROM ${A}`, "county"],
    [
      `SELECT county, sum(cases) FROM ${A} GROUP BY 1 HAVING sum(cases) > 1`,
      "county",
    ],
    [`SELECT county FROM main.${A} LIMIT 2`, "county"],
  ])("preserves numbers when filtering %s by %s", (sql, columnName) => {
    expect(isSameAsFilteringResult({ sql, columnName })).toBe(true);
  });

  it.each([
    `SELECT upper(county) AS county FROM ${A}`,
    `SELECT county FROM ${A} LIMIT 2`,
    `SELECT county FROM ${A} OFFSET 2`,
    `SELECT DISTINCT ON (county) county FROM ${A}`,
    `SELECT county FROM ${A} UNION ALL SELECT county FROM ${A}`,
    `SELECT county, row_number() OVER () FROM ${A}`,
    `SELECT county FROM ${A} WHERE cases > (SELECT min(cases) FROM ${A})`,
    `SELECT county, sum(cases) FROM ${A} GROUP BY ROLLUP(county)`,
    `SELECT county FROM another_table`,
  ])("cannot guarantee equal numbers for %s", (sql) => {
    expect(isSameAsFilteringResult({ sql, columnName: "county" })).toBe(false);
  });
});
