/**
 * Executed tests for `buildBucketedListValueSql`: per-period value picker
 * rules, NULL filtering, tie-breaking, and date ordering.
 */
import { describe, expect, it } from "vitest";
import {
  buildExpectedPeriods,
  readPeriods,
  SCORE_MONTHS,
} from "@/clients/qetl/QueryMediator/conceptRelation/buildBucketedListValueSql/__tests__/buildBucketedListValueSql.fixtures";

describe("buildBucketedListValueSql", () => {
  it.each([
    { ruleType: "first", values: [1, 10, 7, 5] },
    { ruleType: "sum", values: [1, 110, 7, 19] },
    { ruleType: "avg", values: [1, 27.5, 7, 6.333333333333333] },
    { ruleType: "count", values: [1, 4, 1, 3] },
    { ruleType: "max", values: [1, 50, 7, 8] },
    { ruleType: "min", values: [1, 10, 7, 5] },
    { ruleType: "most_frequent", values: [1, 10, 7, 5] },
  ] as const)(
    "gives the $ruleType of each month's non-NULL scores",
    async ({ ruleType, values }) => {
      const periods = await readPeriods({ ruleType });

      expect(periods.p1).toEqual(buildExpectedPeriods(values));
    },
  );

  it("keeps the first non-NULL value in file order, not the earliest date", async () => {
    const periods = await readPeriods({ ruleType: "first" });

    expect(periods.p1?.[1]).toEqual({ bucket: "2026-01-01", value: 10 });
    expect(periods.p1?.[2]).toEqual({ bucket: "2026-02-01", value: 7 });
  });

  it("breaks a most frequent tie within a month by value, not by file order", async () => {
    const periods = await readPeriods({
      ruleType: "most_frequent",
      selectColumnName: "region",
      columnDataType: "varchar",
    });

    expect(periods.p1?.[1]).toEqual({ bucket: "2026-01-01", value: "North" });
  });

  it("never picks NULL as a month's most frequent value", async () => {
    const periods = await readPeriods({
      ruleType: "most_frequent",
      selectColumnName: "region",
      columnDataType: "varchar",
    });

    expect(periods.p1?.[3]).toEqual({ bucket: "2026-04-01", value: "West" });
  });

  it("gives each month's last and first region for max and min", async () => {
    const [maxPeriods, minPeriods] = await Promise.all([
      readPeriods({
        ruleType: "max",
        selectColumnName: "region",
        columnDataType: "varchar",
      }),
      readPeriods({
        ruleType: "min",
        selectColumnName: "region",
        columnDataType: "varchar",
      }),
    ]);

    expect(maxPeriods.p1).toEqual(
      buildExpectedPeriods(["North", "South", "East", "West"]),
    );
    expect(minPeriods.p1).toEqual(
      buildExpectedPeriods(["North", "East", "East", "West"]),
    );
  });

  it("compares text max and min alphabetically, ignoring case and accents", async () => {
    const [maxPeriods, minPeriods] = await Promise.all([
      readPeriods({
        ruleType: "max",
        selectColumnName: "label",
        columnDataType: "varchar",
      }),
      readPeriods({
        ruleType: "min",
        selectColumnName: "label",
        columnDataType: "varchar",
      }),
    ]);

    expect(maxPeriods.p1).toEqual(
      buildExpectedPeriods(["mango", "zebra", "apple", "Banana"]),
    );
    expect(minPeriods.p1).toEqual(
      buildExpectedPeriods(["mango", "Ángel", "Apple", "Banana"]),
    );
  });

  it("drops a row with no date instead of giving it a period", async () => {
    const periods = await readPeriods({ ruleType: "max" });

    const buckets = (periods.p1 ?? []).map((period) => {
      return period.bucket;
    });
    expect(buckets).not.toContain(null);
    expect(
      (periods.p1 ?? []).map((period) => {
        return period.value;
      }),
    ).not.toContain(99);
  });

  it("leaves out a month whose only values are NULL", async () => {
    const periods = await readPeriods({ ruleType: "count" });

    expect(
      (periods.p1 ?? []).map((period) => {
        return period.bucket;
      }),
    ).toEqual(SCORE_MONTHS);
  });

  it("orders months by date even when the earliest month is written last", async () => {
    const periods = await readPeriods({ ruleType: "first" });

    expect(periods.p1?.[0]).toEqual({ bucket: "2025-12-01", value: 1 });
  });

  it("gives an empty list to a record with only NULL values and to one with no rows", async () => {
    const periods = await readPeriods({ ruleType: "avg" });

    expect(periods.p2).toEqual([]);
    expect(periods.p3).toEqual([]);
  });
});
