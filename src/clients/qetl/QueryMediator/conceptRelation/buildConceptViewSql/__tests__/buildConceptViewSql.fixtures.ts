/** Shared DuckDB fixtures and query helpers for `buildConceptViewSql` tests. */

import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getRowNumberedViewName } from "@/clients/DuckDbClient/duckDbSqlText";
import { buildConceptViewSql } from "@/clients/qetl/QueryMediator/conceptRelation/buildConceptViewSql/buildConceptViewSql";
import { withDuckDb } from "../../../../../../../tests/integration/queries/executedDuckDb";
import type { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute";
import type { ConceptAttributeColumn } from "@/clients/qetl/QueryMediator/conceptRelation/buildConceptViewSql/buildConceptViewSql";
import type { DuckDBConnection } from "@duckdb/node-api";

/** Dataset a available to build concept view SQL tests. */
export const DATASET_A = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
/** Dataset b available to build concept view SQL tests. */
export const DATASET_B = "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb";
/** Dataset c available to build concept view SQL tests. */
export const DATASET_C = "dddddddd-4444-4444-8444-dddddddddddd";
/** Concept view available to build concept view SQL tests. */
export const CONCEPT_VIEW = "concept_cccccccc-3333-4333-8333-cccccccccccc";
/** Spine available to build concept view SQL tests. */
export const SPINE = `${CONCEPT_VIEW}__individuals`;

/** Dataset typed available to build concept view SQL tests. */
export const DATASET_TYPED = "ffffffff-6666-4666-8666-ffffffffffff";
/** Typed view available to build concept view SQL tests. */
export const TYPED_VIEW = "concept_eeeeeeee-5555-4555-8555-eeeeeeeeeeee";
/** Typed spine available to build concept view SQL tests. */
export const TYPED_SPINE = `${TYPED_VIEW}__individuals`;

/** The fixture a view is built over: how to seed it and what to call it. */
export type ViewWorld = Readonly<{
  seed: (connection: DuckDBConnection) => Promise<void>;
  viewName: string;
  spineTableName: string;
}>;

async function _writeDefaultParquetFiles({
  connection,
  paths,
}: {
  connection: DuckDBConnection;
  paths: Readonly<{ pathA: string; pathB: string; pathC: string }>;
}): Promise<void> {
  await connection.run(`
    COPY (
      SELECT * FROM (VALUES
        ('p1', 41, 'blue'),
        ('p1', 42, 'green'),
        ('p2', 50, 'red')
      ) AS t(person_id, age_years, tag)
    ) TO '${paths.pathA}' (FORMAT parquet)
  `);
  await connection.run(`
    COPY (
      SELECT * FROM (VALUES
        ('p1', 'North'),
        ('p2', 'South'),
        ('p2', 'East')
      ) AS t(hh_id, region_name)
    ) TO '${paths.pathB}' (FORMAT parquet)
  `);
  await connection.run(`
    COPY (
      SELECT * FROM (VALUES
        ('p1', CAST(NULL AS VARCHAR)),
        ('p1', 'Ada'),
        ('p2', NULL),
        ('p2', NULL),
        ('p2', 'Bo')
      ) AS t(person_id, nickname)
    ) TO '${paths.pathC}' (FORMAT parquet)
  `);
}

/** Seeds three contributing parquet datasets, their views, and the spine. */
export async function seedDefaultConceptWorld(
  connection: DuckDBConnection,
): Promise<void> {
  const runId = randomUUID();
  const pathA = join(tmpdir(), `ava-concept-a-${runId}.parquet`);
  const pathB = join(tmpdir(), `ava-concept-b-${runId}.parquet`);
  const pathC = join(tmpdir(), `ava-concept-c-${runId}.parquet`);
  await _writeDefaultParquetFiles({
    connection,
    paths: { pathA, pathB, pathC },
  });

  await connection.run(`
    CREATE VIEW "${DATASET_A}" AS SELECT * FROM read_parquet('${pathA}');
    CREATE VIEW "${DATASET_B}" AS SELECT * FROM read_parquet('${pathB}');
    CREATE VIEW "${DATASET_C}" AS SELECT * FROM read_parquet('${pathC}');
    CREATE VIEW "${getRowNumberedViewName(DATASET_A)}" AS
      SELECT * FROM read_parquet('${pathA}', file_row_number = true);
    CREATE VIEW "${getRowNumberedViewName(DATASET_B)}" AS
      SELECT * FROM read_parquet('${pathB}', file_row_number = true);
    CREATE VIEW "${getRowNumberedViewName(DATASET_C)}" AS
      SELECT * FROM read_parquet('${pathC}', file_row_number = true);
    CREATE TABLE "${SPINE}" AS
      SELECT * FROM (VALUES
        ('p1', 'Suspected'),
        ('p2', 'Confirmed'),
        ('p3', 'Suspected')
      ) AS t(external_id, status);
  `);
}

/** Seeds one typed parquet dataset covering all value-picker column types. */
export async function seedTypedConceptWorld(
  connection: DuckDBConnection,
): Promise<void> {
  const path = join(tmpdir(), `ava-concept-typed-${randomUUID()}.parquet`);
  await connection.run(`
    COPY (
      SELECT * FROM (VALUES
        ('p1', '9', 3::BIGINT, 1.5::DOUBLE, DATE '2024-03-01', TIME '08:00', TIMESTAMP '2024-03-01 08:00', 'apple', NULL, UUID '00000000-0000-4000-8000-000000000001'),
        ('p1', '10', 3::BIGINT, NULL::DOUBLE, DATE '2024-03-01', TIME '17:30', TIMESTAMP '2024-03-09 17:30', 'Zebra', NULL, UUID '00000000-0000-4000-8000-000000000002'),
        ('p1', NULL, NULL::BIGINT, 2.5::DOUBLE, NULL::DATE, NULL::TIME, NULL::TIMESTAMP, 'Ángel', NULL, NULL),
        ('p1', NULL, NULL::BIGINT, NULL::DOUBLE, NULL::DATE, NULL::TIME, NULL::TIMESTAMP, 'Apple', NULL, NULL),
        ('p2', NULL, NULL::BIGINT, NULL::DOUBLE, NULL::DATE, NULL::TIME, NULL::TIMESTAMP, NULL, NULL, NULL),
        ('p2', NULL, NULL::BIGINT, NULL::DOUBLE, NULL::DATE, NULL::TIME, NULL::TIMESTAMP, 'apple', 'Apple', NULL),
        ('p2', NULL, NULL::BIGINT, NULL::DOUBLE, NULL::DATE, NULL::TIME, NULL::TIMESTAMP, 'Apple', 'apple', NULL)
      ) AS t(person_id, code, visits, weight, seen_on, seen_time, seen_at, word, word_reversed, ref)
    ) TO '${path}' (FORMAT parquet)
  `);
  await connection.run(`
    CREATE VIEW "${DATASET_TYPED}" AS SELECT * FROM read_parquet('${path}');
    CREATE VIEW "${getRowNumberedViewName(DATASET_TYPED)}" AS
      SELECT * FROM read_parquet('${path}', file_row_number = true);
    CREATE TABLE "${TYPED_SPINE}" AS
      SELECT * FROM (VALUES ('p1', 'Active'), ('p2', 'Active'), ('p3', 'Active'))
        AS t(external_id, status);
  `);
}

/** Default world available to build concept view SQL tests. */
export const DEFAULT_WORLD: ViewWorld = {
  /** Seed used by the build concept view SQL test assertions. */
  seed: seedDefaultConceptWorld,
  /** View name used by the build concept view SQL test assertions. */
  viewName: CONCEPT_VIEW,
  /** Spine table name used by the build concept view SQL test assertions. */
  spineTableName: SPINE,
};

/** Typed world available to build concept view SQL tests. */
export const TYPED_WORLD: ViewWorld = {
  /** Seed used by the build concept view SQL test assertions. */
  seed: seedTypedConceptWorld,
  /** View name used by the build concept view SQL test assertions. */
  viewName: TYPED_VIEW,
  /** Spine table name used by the build concept view SQL test assertions. */
  spineTableName: TYPED_SPINE,
};

/** Age available to build concept view SQL tests. */
export const AGE: ConceptAttributeColumn = {
  kind: "dataset_column",
  attributeId: "attr-age" as ConceptAttribute.Id,
  attributeName: "age",
  selectColumnName: "age_years",
  datasetId: DATASET_A,
  primaryKeyColumnName: "person_id",
  columnDataType: "bigint",
  valuePickerRuleType: "first",
  valueShape: "single",
};

/** Region available to build concept view SQL tests. */
export const REGION: ConceptAttributeColumn = {
  kind: "dataset_column",
  attributeId: "attr-region" as ConceptAttribute.Id,
  attributeName: "region",
  selectColumnName: "region_name",
  datasetId: DATASET_B,
  primaryKeyColumnName: "hh_id",
  columnDataType: "varchar",
  valuePickerRuleType: "most_frequent",
  valueShape: "single",
};

/** Tags available to build concept view SQL tests. */
export const TAGS: ConceptAttributeColumn = {
  kind: "dataset_column",
  attributeId: "attr-tags" as ConceptAttribute.Id,
  attributeName: "tags",
  selectColumnName: "tag",
  datasetId: DATASET_A,
  primaryKeyColumnName: "person_id",
  columnDataType: "varchar",
  valueShape: "list",
};

/** Note available to build concept view SQL tests. */
export const NOTE: ConceptAttributeColumn = {
  kind: "unmapped",
  attributeId: "attr-note" as ConceptAttribute.Id,
  attributeName: "note",
  duckDbDataType: "VARCHAR",
  valueShape: "single",
};

/** Notes available to build concept view SQL tests. */
export const NOTES: ConceptAttributeColumn = {
  kind: "unmapped",
  attributeId: "attr-notes" as ConceptAttribute.Id,
  attributeName: "notes",
  duckDbDataType: "VARCHAR",
  valueShape: "list",
};

/** Nickname available to build concept view SQL tests. */
export const NICKNAME = {
  kind: "dataset_column",
  attributeId: "attr-nickname" as ConceptAttribute.Id,
  attributeName: "nickname",
  selectColumnName: "nickname",
  datasetId: DATASET_C,
  primaryKeyColumnName: "person_id",
  columnDataType: "varchar",
  valuePickerRuleType: "first",
  valueShape: "single",
} as const satisfies ConceptAttributeColumn;

/** Normalizes DuckDB bigint and list wrappers into plain JS values. */
export function normalizeConceptRow(
  row: Record<string, unknown>,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(row).map(([key, value]) => {
      if (typeof value === "bigint") {
        return [key, Number(value)];
      }
      if (value !== null && typeof value === "object" && "items" in value) {
        return [key, (value as { items: unknown[] }).items];
      }
      return [key, value];
    }),
  );
}

/** Seeds `world`, creates the concept view, and runs `run` on it. */
export async function withConceptView<Result>(
  options: Readonly<{
    world: ViewWorld;
    attributeColumns: readonly ConceptAttributeColumn[];
    run: (connection: DuckDBConnection) => Promise<Result>;
  }>,
): Promise<Result> {
  const { world, attributeColumns, run } = options;
  return await withDuckDb(async (connection) => {
    await world.seed(connection);
    await connection.run(
      buildConceptViewSql({
        viewName: world.viewName,
        spineTableName: world.spineTableName,
        attributeColumns,
      }),
    );
    return await run(connection);
  });
}

/** Creates the default concept view from `attributeColumns` and reads rows. */
export async function queryConceptView(
  attributeColumns: readonly ConceptAttributeColumn[],
): Promise<Array<Record<string, unknown>>> {
  return await withConceptView({
    world: DEFAULT_WORLD,
    attributeColumns,
    run: async (connection) => {
      const reader = await connection.runAndReadAll(
        `SELECT * FROM "${DEFAULT_WORLD.viewName}" ORDER BY external_id`,
      );
      return reader.getRowObjects().map(normalizeConceptRow);
    },
  });
}
