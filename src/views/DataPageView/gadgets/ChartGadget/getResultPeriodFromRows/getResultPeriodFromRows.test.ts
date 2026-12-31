import { describe, expect, it } from "vitest";
import { getResultPeriodFromRows } from "./getResultPeriodFromRows";

describe("getResultPeriodFromRows", () => {
  it("finds the earliest and latest dates in the first date column", () => {
    expect(
      getResultPeriodFromRows({
        rows: [{ date: "2020-12-01" }, { date: "2020-05-01" }, { date: null }],
        dateColumns: new Set(["date"]),
      }),
    ).toEqual({ first: "2020-05-01", last: "2020-12-01" });
  });
  it("accepts epoch millisecond dates from DuckDB", () => {
    expect(
      getResultPeriodFromRows({
        rows: [{ date: Date.UTC(2020, 4, 1) }, { date: Date.UTC(2020, 11, 1) }],
        dateColumns: new Set(["date"]),
      }),
    ).toEqual({
      first: "2020-05-01T00:00:00.000Z",
      last: "2020-12-01T00:00:00.000Z",
    });
  });
  it("returns undefined without valid dates", () => {
    expect(
      getResultPeriodFromRows({
        rows: [{ date: null }],
        dateColumns: new Set(["date"]),
      }),
    ).toBeUndefined();
    expect(
      getResultPeriodFromRows({
        rows: [{ date: "2020-05-01" }],
        dateColumns: new Set(),
      }),
    ).toBeUndefined();
  });
});
