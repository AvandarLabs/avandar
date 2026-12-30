import { describe, expect, it } from "vitest";
import { getResultPeriod } from "./getResultPeriod";

describe("getResultPeriod", () => {
  it("finds the earliest and latest dates in the first date column", () => {
    expect(
      getResultPeriod(
        [{ date: "2020-12-01" }, { date: "2020-05-01" }, { date: null }],
        new Set(["date"]),
      ),
    ).toEqual({ first: "2020-05-01", last: "2020-12-01" });
  });
  it("accepts epoch millisecond dates from DuckDB", () => {
    expect(
      getResultPeriod(
        [{ date: Date.UTC(2020, 4, 1) }, { date: Date.UTC(2020, 11, 1) }],
        new Set(["date"]),
      ),
    ).toEqual({
      first: "2020-05-01T00:00:00.000Z",
      last: "2020-12-01T00:00:00.000Z",
    });
  });
  it("returns undefined without valid dates", () => {
    expect(
      getResultPeriod([{ date: null }], new Set(["date"])),
    ).toBeUndefined();
    expect(
      getResultPeriod([{ date: "2020-05-01" }], new Set()),
    ).toBeUndefined();
  });
});
