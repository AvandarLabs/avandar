/**
 * Executed tests for `buildBucketedListValueSql`: period grains, time zones,
 * quoting, types, determinism, and SQL analyzer compatibility.
 */
import { describe, expect, it } from "vitest";
import {
  buildBucketedListTypeSql,
  buildBucketedListValueSql,
} from "@/clients/qetl/QueryMediator/conceptRelation/buildBucketedListValueSql/buildBucketedListValueSql";
import {
  buildExpectedPeriods,
  describeBucketedFields,
  READINGS,
  readPeriods,
  SCORE_PER_MONTH,
  VISITS,
} from "@/clients/qetl/QueryMediator/conceptRelation/buildBucketedListValueSql/__tests__/buildBucketedListValueSql.fixtures";
import { DuckDbSqlAnalyzer } from "@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer";
import { withDuckDb } from "../../../../../../../tests/integration/queries/executedDuckDb";

describe("buildBucketedListValueSql grains, zones, and types", () => {
  it.each(
    (
      [
        [
          "day",
          ["2025-12-31", "2026-01-04", "2026-01-07", "2026-05-20"],
          [1, 1, 1, 1],
        ],
        ["week", ["2025-12-29", "2026-01-05", "2026-05-18"], [2, 1, 1]],
        ["month", ["2025-12-01", "2026-01-01", "2026-05-01"], [1, 2, 1]],
        ["quarter", ["2025-10-01", "2026-01-01", "2026-04-01"], [1, 2, 1]],
        ["year", ["2025-01-01", "2026-01-01"], [1, 3]],
      ] as const
    ).flatMap(([bucketGrain, buckets, counts]) => {
      return [
        {
          bucketGrain,
          columnType: "TIMESTAMP",
          bucketColumnName: "read_at",
          buckets,
          counts,
        },
        {
          bucketGrain,
          columnType: "DATE",
          bucketColumnName: "read_on",
          buckets,
          counts,
        },
      ];
    }),
  )(
    "starts each $bucketGrain on its first day for a $columnType column",
    async ({ bucketGrain, bucketColumnName, buckets, counts }) => {
      const periods = await readPeriods({
        datasetId: READINGS,
        selectColumnName: "reading",
        bucketColumnName,
        bucketGrain,
        ruleType: "count",
      });

      expect(periods.p1).toEqual(buildExpectedPeriods(counts, buckets));
    },
  );

  it.each(["Asia/Tokyo", "America/Los_Angeles"])(
    "buckets a column without a time zone the same under %s",
    async (sessionTimeZone) => {
      const periods = await readPeriods(
        {
          datasetId: READINGS,
          selectColumnName: "reading",
          bucketColumnName: "read_at",
          bucketGrain: "month",
          ruleType: "count",
        },
        sessionTimeZone,
      );

      expect(periods.p1).toEqual(
        buildExpectedPeriods([1, 2, 1], [
          "2025-12-01",
          "2026-01-01",
          "2026-05-01",
        ]),
      );
    },
  );

  it.each(["UTC", "Asia/Tokyo", "America/Los_Angeles"])(
    "buckets a time zone column in UTC under a %s session",
    async (sessionTimeZone) => {
      const options = {
        datasetId: READINGS,
        selectColumnName: "reading",
        bucketColumnName: "read_zoned",
        isBucketColumnZoned: true,
        ruleType: "count",
      } as const;

      const [monthPeriods, dayPeriods, weekPeriods] = await Promise.all([
        readPeriods({ ...options, bucketGrain: "month" }, sessionTimeZone),
        readPeriods({ ...options, bucketGrain: "day" }, sessionTimeZone),
        readPeriods({ ...options, bucketGrain: "week" }, sessionTimeZone),
      ]);

      expect(monthPeriods.p1).toEqual(
        buildExpectedPeriods([1, 3], ["2025-12-01", "2026-01-01"]),
      );
      expect(dayPeriods.p1).toEqual(
        buildExpectedPeriods(
          [1, 1, 1, 1],
          ["2025-12-31", "2026-01-01", "2026-01-15", "2026-01-31"],
        ),
      );
      expect(weekPeriods.p1).toEqual(
        buildExpectedPeriods([2, 1, 1], [
          "2025-12-29",
          "2026-01-12",
          "2026-01-26",
        ]),
      );
    },
  );

  it("reads a value column whose name contains a double quote", async () => {
    const periods = await readPeriods({
      selectColumnName: 'dose "x"',
      ruleType: "first",
    });

    expect(periods.p1).toEqual(buildExpectedPeriods([2, 20, 14, 10]));
  });

  it("reads a value column named like the spine's key column from the dataset", async () => {
    const periods = await readPeriods({
      selectColumnName: "external_id",
      columnDataType: "varchar",
      ruleType: "first",
    });

    expect(periods.p1).toEqual(
      buildExpectedPeriods(["mango", "zebra", "apple", "Banana"]),
    );
  });

  it("types each field as a list of bucket and value structs", async () => {
    const types = await describeBucketedFields({
      first: { ruleType: "first" },
      avg: { ruleType: "avg" },
      count: { ruleType: "count" },
      "max region": {
        ruleType: "max",
        selectColumnName: "region",
        columnDataType: "varchar",
      },
    });

    expect(types).toEqual({
      first: 'STRUCT(bucket DATE, "value" INTEGER)[]',
      avg: 'STRUCT(bucket DATE, "value" DOUBLE)[]',
      count: 'STRUCT(bucket DATE, "value" BIGINT)[]',
      "max region": 'STRUCT(bucket DATE, "value" VARCHAR)[]',
    });
  });

  it("returns the same first and most frequent months across ten runs", async () => {
    const runs = await Array.from({ length: 10 }).reduce<Promise<string[]>>(
      async (previousRunsPromise) => {
        const previousRuns = await previousRunsPromise;
        const [first, mostFrequent] = await Promise.all([
          readPeriods({ ruleType: "first" }),
          readPeriods({
            ruleType: "most_frequent",
            selectColumnName: "region",
            columnDataType: "varchar",
          }),
        ]);
        return [
          ...previousRuns,
          JSON.stringify([first.p1, mostFrequent.p1]),
        ];
      },
      Promise.resolve([]),
    );

    expect(new Set(runs).size).toBe(1);
  });

  it.each([
    "first",
    "sum",
    "avg",
    "count",
    "max",
    "min",
    "most_frequent",
  ] as const)(
    "emits SQL the analyzer reads as one plain query for %s",
    (ruleType) => {
      const sql = `SELECT ${buildBucketedListValueSql({ ...SCORE_PER_MONTH, ruleType })} AS field FROM "${READINGS}" individuals`;

      expect(sql).not.toContain("$");
      expect(sql).not.toMatch(/\/\*|\*\//);
      expect(sql).not.toMatch(/\bE'/i);
      expect(DuckDbSqlAnalyzer.isSinglePlainQuery(sql)).toBe(true);
      expect(DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(sql)).toEqual({
        kind: "read",
        relations: expect.arrayContaining([{ kind: "dataset", id: VISITS }]),
        internalTableNames: [],
      });
    },
  );
});

describe("buildBucketedListTypeSql", () => {
  it("casts NULL to the per-period list of a value type", async () => {
    const typeName = await withDuckDb(async (connection) => {
      const reader = await connection.runAndReadAll(
        `SELECT typeof(CAST(NULL AS ${buildBucketedListTypeSql("DOUBLE")})) AS type_name`,
      );
      return reader.getRowObjectsJson()[0]?.type_name;
    });

    expect(typeName).toBe('STRUCT(bucket DATE, "value" DOUBLE)[]');
  });
});
