/** Shared fixtures and DuckDB helpers for `buildBucketedListValueSql` tests. */

import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getRowNumberedViewName } from "@/clients/DuckDbClient/duckDbSqlText";
import { buildBucketedListValueSql } from "@/clients/qetl/QueryMediator/conceptRelation/buildBucketedListValueSql/buildBucketedListValueSql";
import { withDuckDb } from "../../../../../../../tests/integration/queries/executedDuckDb";
import type { BucketedListValueSqlOptions } from "@/clients/qetl/QueryMediator/conceptRelation/buildBucketedListValueSql/buildBucketedListValueSql";
import type { DuckDBConnection } from "@duckdb/node-api";

/** Visits available to build bucketed list value SQL tests. */
export const VISITS = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
/** Readings available to build bucketed list value SQL tests. */
export const READINGS = "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb";
/** Spine available to build bucketed list value SQL tests. */
export const SPINE =
  "concept_cccccccc-3333-4333-8333-cccccccccccc__individuals";

/** Monthly `first` of the score; each test overrides what it needs. */
export const SCORE_PER_MONTH: BucketedListValueSqlOptions = {
  datasetId: VISITS,
  selectColumnName: "score",
  columnDataType: "bigint",
  primaryKeyColumnName: "person_id",
  bucketColumnName: "Visit date",
  isBucketColumnZoned: false,
  bucketGrain: "month",
  ruleType: "first",
  externalIdsTable: "individuals",
  externalIdColumn: "external_id",
};

/** The months `p1` has a non-NULL score in, in date order. */
export const SCORE_MONTHS = [
  "2025-12-01",
  "2026-01-01",
  "2026-02-01",
  "2026-04-01",
];

/** One `{ bucket, value }` entry returned by a per-period list column. */
export type Period = { bucket: string; value: unknown };

async function _writeVisitsParquet({
  connection,
  visitsPath,
}: {
  connection: DuckDBConnection;
  visitsPath: string;
}): Promise<void> {
  await connection.run(`
    COPY (
      SELECT
        *,
        score * 2 AS "dose ""x""",
        label AS external_id
      FROM (VALUES
        ('p1', DATE '2026-01-05', 10, 'South', 'zebra'),
        ('p1', DATE '2026-01-20', 20, 'North', 'Ángel'),
        ('p1', DATE '2026-01-25', NULL, 'North', 'Apple'),
        ('p1', DATE '2026-01-28', 30, 'South', 'apple'),
        ('p1', DATE '2026-02-03', NULL, NULL, 'apple'),
        ('p1', DATE '2026-02-10', 7, 'East', 'Apple'),
        ('p1', NULL, 99, 'West', 'zzz'),
        ('p1', DATE '2026-03-15', NULL, NULL, NULL),
        ('p1', DATE '2026-04-01', 5, 'West', NULL),
        ('p1', DATE '2026-04-02', 6, NULL, NULL),
        ('p1', DATE '2026-04-03', 8, NULL, 'Banana'),
        ('p1', DATE '2025-12-31', 1, 'North', 'mango'),
        ('p1', DATE '2026-01-01', 50, 'East', NULL),
        ('p2', DATE '2026-01-10', NULL, NULL, NULL)
      ) AS t(person_id, "Visit date", score, region, label)
    ) TO '${visitsPath}' (FORMAT parquet)
  `);
}

async function _writeReadingsParquet({
  connection,
  readingsPath,
}: {
  connection: DuckDBConnection;
  readingsPath: string;
}): Promise<void> {
  await connection.run(`
    COPY (
      SELECT * FROM (VALUES
        ('p1', TIMESTAMP '2026-01-04 23:59:59', DATE '2026-01-04', 1, TIMESTAMPTZ '2026-01-31 23:30:00+00'),
        ('p1', TIMESTAMP '2026-01-07 10:00:00', DATE '2026-01-07', 1, TIMESTAMPTZ '2026-01-01 02:00:00+00'),
        ('p1', TIMESTAMP '2026-05-20 08:00:00', DATE '2026-05-20', 1, TIMESTAMPTZ '2026-01-15 12:00:00+00'),
        ('p1', TIMESTAMP '2025-12-31 23:00:00', DATE '2025-12-31', 1, TIMESTAMPTZ '2025-12-31 23:00:00+00')
      ) AS t(person_id, read_at, read_on, reading, read_zoned)
    ) TO '${readingsPath}' (FORMAT parquet)
  `);
}

/** Seeds the visits and readings parquet views and individuals spine. */
export async function seedBucketedWorld(
  connection: DuckDBConnection,
): Promise<void> {
  const visitsPath = join(
    tmpdir(),
    `ava-bucketed-visits-${randomUUID()}.parquet`,
  );
  const readingsPath = join(
    tmpdir(),
    `ava-bucketed-readings-${randomUUID()}.parquet`,
  );
  await _writeVisitsParquet({ connection, visitsPath });
  await _writeReadingsParquet({ connection, readingsPath });
  await connection.run(`
    CREATE VIEW "${getRowNumberedViewName(VISITS)}" AS
      SELECT * FROM read_parquet('${visitsPath}', file_row_number = true);
    CREATE VIEW "${getRowNumberedViewName(READINGS)}" AS
      SELECT * FROM read_parquet('${readingsPath}', file_row_number = true);
    CREATE TABLE "${SPINE}" AS
      SELECT * FROM (VALUES ('p1'), ('p2'), ('p3')) AS t(external_id);
  `);
}

/** Reads each record's per-period list as plain JSON. */
export async function readPeriods(
  overrides: Partial<BucketedListValueSqlOptions> = {},
  sessionTimeZone: string = "UTC",
): Promise<Record<string, Period[]>> {
  const fieldSql = buildBucketedListValueSql({
    ...SCORE_PER_MONTH,
    ...overrides,
  });
  return await withDuckDb(async (connection) => {
    await seedBucketedWorld(connection);
    await connection.run(`SET TimeZone = '${sessionTimeZone}'`);
    const reader = await connection.runAndReadAll(`
      SELECT
        individuals.external_id AS external_id,
        CAST(to_json(${fieldSql}) AS VARCHAR) AS field_json
      FROM "${SPINE}" individuals
      ORDER BY external_id
    `);
    return Object.fromEntries(
      reader.getRowObjectsJson().map((row) => {
        return [
          String(row.external_id),
          JSON.parse(String(row.field_json)) as Period[],
        ];
      }),
    );
  });
}

/** Pairs each of `buckets` with the value at the same position. */
export function buildExpectedPeriods(
  values: readonly unknown[],
  buckets: readonly string[] = SCORE_MONTHS,
): Period[] {
  return buckets.map((bucket, index) => {
    return { bucket, value: values[index] };
  });
}

/** Returns the DuckDB type of each named field via `DESCRIBE`. */
export async function describeBucketedFields(
  fields: Readonly<Record<string, Partial<BucketedListValueSqlOptions>>>,
): Promise<Record<string, string>> {
  const selectors = Object.entries(fields).map(([name, overrides]) => {
    return `${buildBucketedListValueSql({ ...SCORE_PER_MONTH, ...overrides })} AS "${name}"`;
  });
  return await withDuckDb(async (connection) => {
    await seedBucketedWorld(connection);
    await connection.run(`
      CREATE VIEW field_types AS
      SELECT ${selectors.join(",\n")}
      FROM "${SPINE}" individuals
    `);
    const reader = await connection.runAndReadAll("DESCRIBE field_types");
    return Object.fromEntries(
      reader.getRowObjectsJson().map((row) => {
        return [String(row.column_name), String(row.column_type)];
      }),
    );
  });
}
