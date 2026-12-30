/**
 * Pins that DuckDbClient refuses ONLY/LATERAL modifier bypasses, CTE-shadowed
 * catalog introspection commands, and EXPLAIN-wrapped unsupported statements
 * before execution in both workspace and public modes.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DATASET_ID,
  importDuckDbModules,
  PUBLIC_OWNER,
  queryMock,
  resetDuckDbOwnershipMocks,
  SECOND_DATASET_ID,
  stubWorker,
} from "@/clients/DuckDbClient/__tests__/DuckDbClient.ownership.fixtures";

const UNOWNED_DATASET_ID = "55555555-5555-4555-8555-555555555555";
const LOCATION_LOOKUP_TABLE = `"ava_geo_${DATASET_ID}"`;
const UNINSPECTABLE_SOURCE = /uninspectable-source/;
const UNSUPPORTED_SYNTAX = /unsupported-syntax/;

const REFUSED_CASES: readonly [string, string, RegExp][] = [
  [
    "FROM ONLY private lookup",
    `WITH "only" AS (SELECT 1) SELECT * FROM ONLY ${LOCATION_LOOKUP_TABLE}`,
    UNINSPECTABLE_SOURCE,
  ],
  [
    "comma-joined ONLY private lookup",
    `WITH "only" AS (SELECT 1) SELECT * FROM range(1), ONLY ${LOCATION_LOOKUP_TABLE}`,
    UNINSPECTABLE_SOURCE,
  ],
  [
    "JOIN ONLY private lookup",
    `WITH "only" AS (SELECT 1) SELECT * FROM range(1) JOIN ONLY ${LOCATION_LOOKUP_TABLE} ON true`,
    UNINSPECTABLE_SOURCE,
  ],
  [
    "TABLE ONLY private lookup",
    `WITH "only" AS (SELECT 1) SELECT * FROM (TABLE ONLY ${LOCATION_LOOKUP_TABLE})`,
    UNINSPECTABLE_SOURCE,
  ],
  [
    "PIVOT ONLY private lookup",
    `WITH "only" AS (SELECT 1) SELECT * FROM (PIVOT ONLY ${LOCATION_LOOKUP_TABLE} ON address_key USING count(*))`,
    UNINSPECTABLE_SOURCE,
  ],
  [
    "UNPIVOT ONLY private lookup",
    `WITH "only" AS (SELECT 1) SELECT * FROM (UNPIVOT ONLY ${LOCATION_LOOKUP_TABLE} ON latitude INTO NAME n VALUE v)`,
    UNINSPECTABLE_SOURCE,
  ],
  [
    "FROM LATERAL query() reading private lookup",
    `WITH "lateral" AS (SELECT 1) SELECT * FROM LATERAL query('SELECT * FROM ${LOCATION_LOOKUP_TABLE}')`,
    UNINSPECTABLE_SOURCE,
  ],
  [
    "FROM LATERAL query_table() reading private lookup",
    `WITH "lateral" AS (SELECT 1) SELECT * FROM LATERAL query_table('ava_geo_${DATASET_ID}')`,
    UNINSPECTABLE_SOURCE,
  ],
  [
    "FROM LATERAL duckdb_tables()",
    `WITH "lateral" AS (SELECT 1) SELECT * FROM LATERAL duckdb_tables()`,
    UNINSPECTABLE_SOURCE,
  ],
  [
    "CTE-shadowed SHOW TABLES",
    "WITH tables AS (SELECT 1) SELECT * FROM (SHOW TABLES)",
    UNINSPECTABLE_SOURCE,
  ],
  [
    "CTE-shadowed quoted SHOW tables",
    'WITH tables AS (SELECT 1) SELECT * FROM (SHOW "tables")',
    UNINSPECTABLE_SOURCE,
  ],
  [
    "CTE-shadowed SHOW ALL TABLES",
    'WITH "all" AS (SELECT 1) SELECT * FROM (SHOW ALL TABLES)',
    UNINSPECTABLE_SOURCE,
  ],
  [
    "CTE-shadowed DESCRIBE TABLES",
    "WITH tables AS (SELECT 1) SELECT * FROM (DESCRIBE TABLES)",
    UNINSPECTABLE_SOURCE,
  ],
  [
    "CTE-shadowed DESCRIBE ALL",
    'WITH "all" AS (SELECT 1) SELECT * FROM (DESCRIBE ALL)',
    UNINSPECTABLE_SOURCE,
  ],
  [
    "CTE-shadowed SUMMARIZE TABLES",
    "WITH tables AS (SELECT 1) SELECT * FROM (SUMMARIZE TABLES)",
    UNINSPECTABLE_SOURCE,
  ],
  [
    "CTE-shadowed DESC private lookup",
    `WITH "desc" AS (SELECT 1) SELECT * FROM (DESC ${LOCATION_LOOKUP_TABLE})`,
    UNINSPECTABLE_SOURCE,
  ],
  [
    "CTE-shadowed bare DESC subquery",
    'WITH "desc" AS (SELECT 1) SELECT * FROM (DESC)',
    UNINSPECTABLE_SOURCE,
  ],
  [
    "EXPLAIN (FORMAT JSON) DESC private lookup",
    `EXPLAIN (FORMAT JSON) DESC ${LOCATION_LOOKUP_TABLE}`,
    UNINSPECTABLE_SOURCE,
  ],
  [
    "EXPLAIN (ANALYZE) DESC TABLES",
    "EXPLAIN (ANALYZE) DESC TABLES",
    UNINSPECTABLE_SOURCE,
  ],
  [
    "EXPLAIN (ANALYZE) PRAGMA threads=1",
    "EXPLAIN (ANALYZE) PRAGMA threads=1",
    UNSUPPORTED_SYNTAX,
  ],
  [
    "EXPLAIN ANALYZE PRAGMA max_expression_depth=777",
    "EXPLAIN ANALYZE PRAGMA max_expression_depth=777",
    UNSUPPORTED_SYNTAX,
  ],
  [
    "EXPLAIN (ANALYZE) CHECKPOINT",
    "EXPLAIN (ANALYZE) CHECKPOINT",
    UNSUPPORTED_SYNTAX,
  ],
  ["EXPLAIN ANALYZE BEGIN", "EXPLAIN ANALYZE BEGIN", UNSUPPORTED_SYNTAX],
  [
    "EXPLAIN (ANALYZE) PREPARE p1 AS SELECT 1",
    "EXPLAIN (ANALYZE) PREPARE p1 AS SELECT 1",
    UNSUPPORTED_SYNTAX,
  ],
];

function _mockEmptyQueryResult(): void {
  queryMock.mockResolvedValue({
    schema: { fields: [] },
    toArray: () => {
      return [];
    },
  });
}

afterEach(() => {
  resetDuckDbOwnershipMocks();
});

describe("DuckDbClient modifier, catalog-introspection, and EXPLAIN boundary", () => {
  describe.each(REFUSED_CASES)("%s", (_description, sql, expectedError) => {
    it("is refused before execution in workspace mode", async () => {
      vi.resetModules();
      stubWorker();
      const { DuckDbClient } = await importDuckDbModules();

      await expect(DuckDbClient.runRawQuery(sql)).rejects.toThrow(
        expectedError,
      );
      expect(queryMock).not.toHaveBeenCalled();
    });

    it("is refused before execution in public mode", async () => {
      vi.resetModules();
      stubWorker();
      const { DuckDbClient, DatasetDuckDbCoordinator } =
        await importDuckDbModules();
      DatasetDuckDbCoordinator.setPublicSnapshotDatasetOwner({
        datasetId: DATASET_ID,
        owner: PUBLIC_OWNER,
      });
      DatasetDuckDbCoordinator.setPublicSnapshotDatasetOwner({
        datasetId: SECOND_DATASET_ID,
        owner: PUBLIC_OWNER,
      });

      await expect(
        DuckDbClient.runRawQuery(sql, {
          datasetTableReadMode: "public",
          publicSnapshotDuckDbOwner: PUBLIC_OWNER,
        }),
      ).rejects.toThrow(expectedError);
      expect(queryMock).not.toHaveBeenCalled();
    });
  });

  it("enforces public snapshot ownership for FROM ONLY dataset reads", async () => {
    vi.resetModules();
    stubWorker();
    const { DuckDbClient, DatasetDuckDbCoordinator } =
      await importDuckDbModules();
    DatasetDuckDbCoordinator.setPublicSnapshotDatasetOwner({
      datasetId: DATASET_ID,
      owner: PUBLIC_OWNER,
    });

    await expect(
      DuckDbClient.runRawQuery(
        `WITH "only" AS (SELECT 1) SELECT * FROM ONLY "${UNOWNED_DATASET_ID}"`,
        {
          datasetTableReadMode: "public",
          publicSnapshotDuckDbOwner: PUBLIC_OWNER,
        },
      ),
    ).rejects.toThrow(/public/i);
    expect(queryMock).not.toHaveBeenCalled();
  });

  describe.each([
    [
      "quoted CTE named only",
      `WITH "only" AS (SELECT 1) SELECT * FROM "only"`,
    ],
    [
      "quoted CTE named lateral",
      `WITH "lateral" AS (SELECT 1) SELECT * FROM "lateral"`,
    ],
    [
      "ORDER BY parenthesized expression DESC",
      `SELECT * FROM "${DATASET_ID}" ORDER BY (id + 1) DESC`,
    ],
    [
      "AS desc column alias",
      `SELECT description AS desc, name FROM "${DATASET_ID}"`,
    ],
    [
      "CTE with AS desc column alias",
      "WITH t AS (SELECT 1 AS desc) SELECT * FROM t",
    ],
    ["AS show column alias", `SELECT 1 AS show, 2 FROM "${DATASET_ID}"`],
    [
      "ORDER BY explain DESC",
      `SELECT * FROM "${DATASET_ID}" ORDER BY explain DESC`,
    ],
  ])("executes positive control %s", (_description, sql) => {
    it("in workspace mode", async () => {
      vi.resetModules();
      stubWorker();
      _mockEmptyQueryResult();
      const { DuckDbClient } = await importDuckDbModules();

      await expect(DuckDbClient.runRawQuery(sql)).resolves.toMatchObject({
        data: [],
      });
      expect(queryMock).toHaveBeenCalledWith(sql);
    });

    it("in public mode", async () => {
      vi.resetModules();
      stubWorker();
      _mockEmptyQueryResult();
      const { DuckDbClient, DatasetDuckDbCoordinator } =
        await importDuckDbModules();
      DatasetDuckDbCoordinator.setPublicSnapshotDatasetOwner({
        datasetId: DATASET_ID,
        owner: PUBLIC_OWNER,
      });

      await expect(
        DuckDbClient.runRawQuery(sql, {
          datasetTableReadMode: "public",
          publicSnapshotDuckDbOwner: PUBLIC_OWNER,
        }),
      ).resolves.toMatchObject({ data: [] });
      expect(queryMock).toHaveBeenCalledWith(sql);
    });
  });

  it.each([
    ["DESCRIBE dataset", `DESCRIBE "${DATASET_ID}"`],
    [
      "EXPLAIN (FORMAT JSON) DESC dataset",
      `EXPLAIN (FORMAT JSON) DESC "${DATASET_ID}"`,
    ],
    [
      "EXPLAIN ANALYZE SELECT dataset",
      `EXPLAIN ANALYZE SELECT * FROM "${DATASET_ID}"`,
    ],
    [
      "EXPLAIN (FORMAT JSON) SELECT dataset",
      `EXPLAIN (FORMAT JSON) SELECT * FROM "${DATASET_ID}"`,
    ],
  ])("executes workspace positive control %s", async (_description, sql) => {
    vi.resetModules();
    stubWorker();
    _mockEmptyQueryResult();
    const { DuckDbClient } = await importDuckDbModules();

    await expect(DuckDbClient.runRawQuery(sql)).resolves.toMatchObject({
      data: [],
    });
    expect(queryMock).toHaveBeenCalledWith(sql);
  });
});
