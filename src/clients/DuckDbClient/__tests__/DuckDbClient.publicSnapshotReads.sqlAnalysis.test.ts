import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DATASET_ID,
  importDuckDbModules,
  PUBLIC_OWNER,
  queryMock,
  resetDuckDbOwnershipMocks,
  stubWorker,
} from "@/clients/DuckDbClient/__tests__/DuckDbClient.ownership.fixtures";
import { TRUSTED_INTERNAL_SQL } from "@/clients/DuckDbClient/duckDbClientOperations";

/** A case type whose view a workspace query left in DuckDB. */
const CONCEPT_ID = "44444444-4444-4444-8444-444444444444";
const CONCEPT_VIEW = `"concept_${CONCEPT_ID}"`;
const LOCATION_LOOKUP_TABLE = `"ava_geo_${DATASET_ID}"`;

const DATASETS_ONLY = /only read published datasets/i;
const INVALID_SQL = /invalid-sql/;
const QUERY_ONLY = /only run a query/i;
const UNINSPECTABLE_SOURCE = /uninspectable-source/;
const UNSUPPORTED_SYNTAX = /unsupported-syntax/;

afterEach(() => {
  resetDuckDbOwnershipMocks();
});

describe("DuckDbClient public snapshot reads SQL analysis", () => {
  // Each statement below returned private rows when it ran in real DuckDB, and
  // each one is refused before it reaches DuckDB.
  describe.each([
    [
      "TABLE as a subquery",
      `SELECT * FROM (TABLE ${CONCEPT_VIEW})`,
      DATASETS_ONLY,
    ],
    [
      "PIVOT_WIDER",
      `SELECT * FROM (PIVOT_WIDER ${CONCEPT_VIEW} ON a USING max(a))`,
      DATASETS_ONLY,
    ],
    [
      "PIVOT_LONGER",
      `SELECT * FROM (PIVOT_LONGER ${CONCEPT_VIEW} ON a INTO NAME n VALUE v)`,
      DATASETS_ONLY,
    ],
    [
      "a CTE that shadows the view its own body reads",
      `WITH ${CONCEPT_VIEW} AS (SELECT * FROM ${CONCEPT_VIEW})
       SELECT * FROM ${CONCEPT_VIEW}`,
      DATASETS_ONLY,
    ],
    [
      "a recursive CTE whose base term reads the view of the same name",
      `WITH RECURSIVE ${CONCEPT_VIEW} AS (
         SELECT * FROM ${CONCEPT_VIEW}
         UNION ALL SELECT a + 1 FROM ${CONCEPT_VIEW} WHERE a < 3
       ) SELECT * FROM ${CONCEPT_VIEW}`,
      DATASETS_ONLY,
    ],
    [
      "a CTE that shadows the staging table its own body reads",
      `WITH "ava_staging_individuals_${CONCEPT_ID}" AS (
         SELECT * FROM "ava_staging_individuals_${CONCEPT_ID}"
       ) SELECT * FROM "ava_staging_individuals_${CONCEPT_ID}"`,
      DATASETS_ONLY,
    ],
    [
      "a WINDOW name that looks like a CTE",
      `SELECT 'x' FROM range(1) WINDOW ${CONCEPT_VIEW} AS (ORDER BY 1)
       UNION ALL SELECT a FROM ${CONCEPT_VIEW}`,
      DATASETS_ONLY,
    ],
    [
      "a nested block comment",
      `SELECT 1 /* /* */ ' */, (SELECT max(a) FROM ${CONCEPT_VIEW}) --'`,
      UNSUPPORTED_SYNTAX,
    ],
    [
      "an E string",
      `SELECT E'\\'', (SELECT max(a) FROM ${CONCEPT_VIEW}) --'`,
      UNSUPPORTED_SYNTAX,
    ],
    [
      "a dollar-quoted string",
      `SELECT $$'$$, (SELECT max(a) FROM ${CONCEPT_VIEW}) --'`,
      UNSUPPORTED_SYNTAX,
    ],
    [
      "a tagged dollar-quoted string",
      `SELECT $q$'$q$, (SELECT max(a) FROM ${CONCEPT_VIEW}) --'`,
      UNSUPPORTED_SYNTAX,
    ],
    [
      "a line comment ended by a carriage return",
      `SELECT 1 --x\r, (SELECT max(a) FROM ${CONCEPT_VIEW}) AS leaked`,
      DATASETS_ONLY,
    ],
    ["SHOW of a view", `SHOW ${CONCEPT_VIEW}`, QUERY_ONLY],
    ["SHOW TABLES", "SHOW TABLES", UNINSPECTABLE_SOURCE],
    ["SHOW ALL TABLES", "SHOW ALL TABLES", UNINSPECTABLE_SOURCE],
    [
      "a second statement that reads a view",
      `SELECT 1; TABLE ${CONCEPT_VIEW}`,
      INVALID_SQL,
    ],
    [
      "a second statement that is a PRAGMA",
      "SELECT 1; PRAGMA threads=1",
      UNSUPPORTED_SYNTAX,
    ],
    ["a PRAGMA", "PRAGMA threads=1", UNSUPPORTED_SYNTAX],
    ["a second SELECT", "SELECT 1; SELECT 2", QUERY_ONLY],
    ["TABLE as the statement", `TABLE ${CONCEPT_VIEW}`, INVALID_SQL],
    // A string or quoted name made only of a symbol is not that symbol, so it
    // must not shift the nesting the analysis tracks.
    [
      "a string paren inside trim",
      `SELECT trim(BOTH FROM '(') AS t, a FROM ${CONCEPT_VIEW} WHERE ')' <> ''`,
      DATASETS_ONLY,
    ],
    [
      "a string paren beside a shadowed CTE name",
      `SELECT * FROM (WITH ${CONCEPT_VIEW} AS (SELECT 1 AS a)
         SELECT * FROM ${CONCEPT_VIEW} WHERE '(' <> 'x') t
       JOIN ${CONCEPT_VIEW} c ON true WHERE ')' <> 'y'`,
      DATASETS_ONLY,
    ],
    [
      "a recursive CTE that EXCEPTs after its UNION",
      `WITH RECURSIVE ${CONCEPT_VIEW} AS (
         SELECT 'x' AS a UNION SELECT * FROM ${CONCEPT_VIEW} EXCEPT SELECT 'y'
       ) SELECT * FROM ${CONCEPT_VIEW}`,
      DATASETS_ONLY,
    ],
    [
      "a recursive CTE that INTERSECTs after its UNION",
      `WITH RECURSIVE ${CONCEPT_VIEW} AS (
         SELECT 'x' AS a UNION SELECT * FROM ${CONCEPT_VIEW} INTERSECT SELECT 'y'
       ) SELECT * FROM ${CONCEPT_VIEW}`,
      DATASETS_ONLY,
    ],
    [
      "the first table of a parenthesized join",
      `SELECT * FROM (${CONCEPT_VIEW} CROSS JOIN range(1))`,
      DATASETS_ONLY,
    ],
    [
      "a table after a join condition and a comma",
      `SELECT * FROM range(1) r JOIN range(1) s ON true, ${CONCEPT_VIEW}`,
      DATASETS_ONLY,
    ],
    [
      "a table after a CASE in a join condition and a comma",
      `SELECT * FROM range(1) r JOIN range(1) s
         ON CASE WHEN true THEN true END, ${CONCEPT_VIEW}`,
      DATASETS_ONLY,
    ],
  ])("public read of %s", (_description, sql, expectedMessage) => {
    it("is refused before it runs", async () => {
      vi.resetModules();
      stubWorker();
      const { DuckDbClient } = await importDuckDbModules();

      await expect(
        DuckDbClient.runRawQuery(sql, {
          datasetTableReadMode: "public",
          publicSnapshotDuckDbOwner: PUBLIC_OWNER,
        }),
      ).rejects.toThrow(expectedMessage);
      expect(queryMock).not.toHaveBeenCalled();
    });
  });

  // Only a plain query may run in a public read. The analyzer can describe
  // these, but a snapshot has no use for them.
  it.each([
    ["DESCRIBE", `DESCRIBE "${DATASET_ID}"`],
    ["SUMMARIZE", `SUMMARIZE "${DATASET_ID}"`],
    ["EXPLAIN", `EXPLAIN SELECT * FROM "${DATASET_ID}"`],
  ])("refuses a public %s", async (_description, sql) => {
    vi.resetModules();
    stubWorker();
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
    ).rejects.toThrow(/only run a query/i);
    expect(queryMock).not.toHaveBeenCalled();
  });

  it.each([
    ["a SELECT", `SELECT * FROM "${DATASET_ID}"`],
    ["a SELECT with a trailing semicolon", `SELECT * FROM "${DATASET_ID}";`],
    ["a WITH", `WITH a AS (SELECT * FROM "${DATASET_ID}") SELECT * FROM a`],
    ["a FROM-first query", `FROM "${DATASET_ID}" SELECT *`],
    ["a semicolon string", `SELECT ';' AS s FROM "${DATASET_ID}"`],
    ["a paren string", `SELECT '(' AS s, ')' AS t FROM "${DATASET_ID}"`],
    [
      "a join condition with a CASE",
      `SELECT * FROM "${DATASET_ID}" a JOIN range(1) r ON CASE WHEN true THEN true END`,
    ],
    [
      "a parenthesized join",
      `SELECT * FROM ("${DATASET_ID}" a CROSS JOIN range(1) r)`,
    ],
  ])("still allows a public read of %s", async (_description, sql) => {
    vi.resetModules();
    stubWorker();
    queryMock.mockResolvedValue({
      schema: { fields: [] },
      toArray: () => {
        return [];
      },
    });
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
  });

  // Workspace reads build and read case type views on purpose.
  it("still lets a workspace read name a case type's view", async () => {
    vi.resetModules();
    stubWorker();
    queryMock.mockResolvedValue({
      schema: { fields: [] },
      toArray: () => {
        return [];
      },
    });
    const { DuckDbClient } = await importDuckDbModules();

    await expect(
      DuckDbClient.runRawQuery(`SELECT * FROM "concept_${CONCEPT_ID}"`),
    ).resolves.toMatchObject({ data: [] });
  });

  // Private location lookup tables are never exposed to user SQL in either
  // workspace or public mode, and public mode accepts no trusted override.
  describe.each([
    ["SELECT", `SELECT * FROM ${LOCATION_LOOKUP_TABLE}`],
    ["COPY", `COPY ${LOCATION_LOOKUP_TABLE} TO 'lookup.parquet'`],
    [
      "nested read",
      `SELECT * FROM query('SELECT * FROM ${LOCATION_LOOKUP_TABLE}')`,
    ],
    [
      "subquery against an owned dataset",
      `SELECT * FROM "${DATASET_ID}" WHERE id IN (SELECT address_key FROM ${LOCATION_LOOKUP_TABLE})`,
    ],
    [
      "comma join after dot-qualified r.where",
      `SELECT * FROM (SELECT 1 AS "where") r JOIN range(1) t ON r.where = 1, ${LOCATION_LOOKUP_TABLE}`,
    ],
    [
      "comma join after dot-qualified r.qualify",
      `SELECT * FROM (SELECT 1 AS "qualify") r JOIN range(1) t ON r.qualify = 1, ${LOCATION_LOOKUP_TABLE}`,
    ],
    [
      "comma join after dot-qualified r.limit",
      `SELECT * FROM (SELECT 1 AS "limit") r JOIN range(1) t ON r.limit = 1, ${LOCATION_LOOKUP_TABLE}`,
    ],
    [
      "non-recursive self-shadowing CTE",
      `WITH ${LOCATION_LOOKUP_TABLE} AS (SELECT * FROM ${LOCATION_LOOKUP_TABLE}) SELECT * FROM ${LOCATION_LOOKUP_TABLE}`,
    ],
    [
      "recursive CTE base-term read",
      `WITH RECURSIVE ${LOCATION_LOOKUP_TABLE} AS (SELECT * FROM ${LOCATION_LOOKUP_TABLE} UNION ALL SELECT * FROM ${LOCATION_LOOKUP_TABLE}) SELECT * FROM ${LOCATION_LOOKUP_TABLE}`,
    ],
    [
      "recursive CTE with dot-qualified r.union",
      `WITH RECURSIVE ${LOCATION_LOOKUP_TABLE} AS (SELECT r.union, t.* FROM (SELECT 1 AS "union") r, ${LOCATION_LOOKUP_TABLE} t) SELECT * FROM ${LOCATION_LOOKUP_TABLE}`,
    ],
    [
      "UPDATE RETURNING",
      `UPDATE ${LOCATION_LOOKUP_TABLE} SET latitude = latitude RETURNING *`,
    ],
    [
      "ALTER TABLE RENAME TO reject_errors",
      `ALTER TABLE ${LOCATION_LOOKUP_TABLE} RENAME TO "reject_errors"`,
    ],
    [
      "INSERT INTO",
      `INSERT INTO ${LOCATION_LOOKUP_TABLE} VALUES ('evil', 0, 0, 'manual') RETURNING *`,
    ],
    ["DROP TABLE", `DROP TABLE ${LOCATION_LOOKUP_TABLE}`],
    ["TRUNCATE", `TRUNCATE ${LOCATION_LOOKUP_TABLE}`],
    [
      "MERGE INTO",
      `MERGE INTO ${LOCATION_LOOKUP_TABLE} USING (VALUES (1)) t(x) ON false WHEN NOT MATCHED THEN DO NOTHING`,
    ],
  ])("private location lookup %s", (_description, sql) => {
    it("is refused before execution in workspace mode", async () => {
      vi.resetModules();
      stubWorker();
      const { DuckDbClient } = await importDuckDbModules();

      await expect(DuckDbClient.runRawQuery(sql)).rejects.toThrow(
        UNINSPECTABLE_SOURCE,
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

      await expect(
        DuckDbClient.runRawQuery(sql, {
          datasetTableReadMode: "public",
          publicSnapshotDuckDbOwner: PUBLIC_OWNER,
        }),
      ).rejects.toThrow(UNINSPECTABLE_SOURCE);
      expect(queryMock).not.toHaveBeenCalled();
    });
  });

  it("refuses a private location lookup in public mode even when marked trusted internal SQL", async () => {
    vi.resetModules();
    stubWorker();
    const { DuckDbClient } = await importDuckDbModules();

    await expect(
      DuckDbClient.runRawQuery(`SELECT * FROM ${LOCATION_LOOKUP_TABLE}`, {
        datasetTableReadMode: "public",
        publicSnapshotDuckDbOwner: PUBLIC_OWNER,
        [TRUSTED_INTERNAL_SQL]: true,
      }),
    ).rejects.toThrow(UNINSPECTABLE_SOURCE);
    expect(queryMock).not.toHaveBeenCalled();
  });
});
