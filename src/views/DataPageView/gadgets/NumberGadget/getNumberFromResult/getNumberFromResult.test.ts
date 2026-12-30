import { describe, expect, it } from "vitest";
import { getNumberFromResult } from "./getNumberFromResult";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";

const read = ({
  data,
  valueColumn,
}: {
  data: Array<Record<string, unknown>>;
  valueColumn?: string;
}): number | string | undefined => {
  return getNumberFromResult(
    { data, columns: [], numRows: data.length, id: "result" as QueryResult.Id },
    valueColumn,
  );
};
describe("getNumberFromResult", () => {
  it.each([
    ["chosen column", [{ county: "Kern", cases: 12, deaths: 3 }], "deaths", 3],
    ["first number", [{ county: "Kern", cases: 12 }], undefined, 12],
    ["bigint", [{ cases: 12n }], undefined, 12],
    ["numeric text", [{ cases: "12.5" }], undefined, 12.5],
    ["first row", [{ cases: 12 }, { cases: 30 }], undefined, 12],
    [
      "large bigint",
      [{ cases: 9007199254740993n }],
      undefined,
      "9007199254740993",
    ],
    [
      "large integer text",
      [{ cases: "9007199254740993" }],
      undefined,
      "9007199254740993",
    ],
    [
      "large decimal integer text",
      [{ cases: "9007199254740993.0" }],
      undefined,
      "9007199254740993.0",
    ],
    [
      "large exponent integer text",
      [{ cases: "9.007199254740993e15" }],
      undefined,
      "9.007199254740993e15",
    ],
    ["overflowing exponent", [{ cases: "1e309" }], undefined, "1e309"],
    [
      "overflowing integer",
      [{ cases: "9".repeat(310) }],
      undefined,
      "9".repeat(310),
    ],
    ["underflowing nonzero", [{ cases: "-1e-400" }], undefined, "-1e-400"],
    ["exact zero", [{ cases: "0e-400" }], undefined, 0],
    ["nonfinite number", [{ cases: Infinity }], undefined, undefined],
    ["nondecimal text", [{ cases: "0x10" }], undefined, undefined],
    ["blank", [{ cases: null }], undefined, undefined],
  ])("reads %s", (_name, data, column, expected) => {
    expect(read({ data, valueColumn: column })).toBe(expected);
  });
});
