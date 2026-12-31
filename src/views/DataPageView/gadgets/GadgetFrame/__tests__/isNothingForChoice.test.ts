import { expect, it } from "vitest";
import { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import { isNothingForChoice } from "../isNothingForChoice";

const SCOPE = {
  applied: [
    {
      filterId: "county",
      label: "County",
      target: { datasetId: "a", columnName: "county" },
      test: { in: ["Kern"] },
    },
  ],
  skipped: [],
};

it.each<[string, Array<Record<string, unknown>>, string | undefined, boolean]>(
  [
    ["no row", [], "cases", true],
    ["a null value", [{ cases: null }], "cases", true],
    ["only null values", [{ a: null, b: null }], undefined, true],
    ["zero", [{ cases: 0 }], "cases", false],
    ["not a number", [{ cases: Number.NaN }], "cases", false],
    ["infinity", [{ cases: Number.POSITIVE_INFINITY }], "cases", false],
    ["text", [{ cases: "many" }], "cases", false],
    ["a missing column", [{ deaths: 3 }], "cases", false],
    ["one value among nulls", [{ a: null, b: "x" }], undefined, false],
  ],
)("tells %s from nothing", (_, data, valueColumn, expected) => {
  expect(
    isNothingForChoice({
      scope: SCOPE,
      block: {
        id: "number",
        type: "gadget",
        kind: "number",
        settings: { query: { sql: "SELECT 1" }, ...{ valueColumn } },
      },
      state: {
        kind: "ready",
        isRefreshing: false,
        result: {
          type: "rows",
          rows: { ...QueryResult.makeEmpty(), data, numRows: data.length },
        },
      },
    }),
  ).toBe(expected);
});
