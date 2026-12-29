/**
 * Pins that DuckDbClient refuses expression, set-operator, CTE-header,
 * non-ASCII identifier, UNPIVOT, and EXPLAIN-SHOW bypasses targeting private
 * location lookup tables before execution in both workspace and public modes.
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

const LOCATION_LOOKUP_TABLE = `"ava_geo_${DATASET_ID}"`;
const UNINSPECTABLE_SOURCE = /uninspectable-source/;
const UNSUPPORTED_SYNTAX = /unsupported-syntax/;

afterEach(() => {
  resetDuckDbOwnershipMocks();
});

describe("DuckDbClient private location lookup boundary", () => {
  describe.each([
    [
      "SELECT with ON conflict = 1 before comma-joined lookup",
      `SELECT * FROM (SELECT 1 AS conflict) r JOIN range(1) t ON conflict = 1, ${LOCATION_LOOKUP_TABLE}`,
    ],
    [
      "FROM-first with ON conflict = 1 before comma-joined lookup",
      `FROM (SELECT 1 AS conflict) r JOIN range(1) t ON conflict = 1, ${LOCATION_LOOKUP_TABLE} SELECT *`,
    ],
    [
      "JOIN ON with UNION type cast before comma-joined lookup",
      `SELECT * FROM range(1) r JOIN range(1) t ON 1::UNION(a INT, b VARCHAR) IS NOT NULL, ${LOCATION_LOOKUP_TABLE}`,
    ],
    [
      "WITH RECURSIVE using AS union column alias",
      `WITH RECURSIVE ${LOCATION_LOOKUP_TABLE} AS (SELECT 1 AS union, t.* FROM ${LOCATION_LOOKUP_TABLE} t) SELECT * FROM ${LOCATION_LOOKUP_TABLE}`,
    ],
    [
      "WITH RECURSIVE using UNION type cast",
      `WITH RECURSIVE ${LOCATION_LOOKUP_TABLE} AS (SELECT 1::UNION(a INT, b VARCHAR) AS u, t.* FROM ${LOCATION_LOOKUP_TABLE} t) SELECT * FROM ${LOCATION_LOOKUP_TABLE}`,
    ],
    [
      "WITH RECURSIVE using UNION BY NAME",
      `WITH RECURSIVE ${LOCATION_LOOKUP_TABLE} AS (SELECT 1 AS x UNION BY NAME SELECT * FROM ${LOCATION_LOOKUP_TABLE}) SELECT * FROM ${LOCATION_LOOKUP_TABLE}`,
    ],
    [
      "WITH RECURSIVE using UNION ALL BY NAME",
      `WITH RECURSIVE ${LOCATION_LOOKUP_TABLE} AS (SELECT 1 AS x UNION ALL BY NAME SELECT * FROM ${LOCATION_LOOKUP_TABLE}) SELECT * FROM ${LOCATION_LOOKUP_TABLE}`,
    ],
    [
      "WITH delete CTE before UPDATE FROM reject_errors",
      `WITH delete AS (SELECT 1) UPDATE ${LOCATION_LOOKUP_TABLE} SET latitude = latitude FROM reject_errors RETURNING *`,
    ],
    [
      "WITH delete CTE before UPDATE FROM an owned dataset",
      `WITH delete AS (SELECT 1) UPDATE ${LOCATION_LOOKUP_TABLE} SET latitude = latitude FROM "${SECOND_DATASET_ID}" RETURNING *`,
    ],
    [
      "WITH delete CTE before INSERT FROM reject_errors",
      `WITH delete AS (SELECT 1) INSERT INTO ${LOCATION_LOOKUP_TABLE} SELECT 'evil', 0, 0, 'manual' FROM reject_errors RETURNING *`,
    ],
    [
      "bare MERGE with CASE WHEN inside USING subquery",
      `MERGE INTO "${SECOND_DATASET_ID}" USING (SELECT * FROM range(1) r JOIN range(1) t ON CASE WHEN true THEN true END, ${LOCATION_LOOKUP_TABLE}) s ON false WHEN NOT MATCHED THEN INSERT VALUES (1, s.address_key) RETURNING *`,
    ],
    [
      "WITH ... MERGE with CASE WHEN inside USING subquery",
      `WITH c AS (SELECT 1) MERGE INTO "${SECOND_DATASET_ID}" USING (SELECT * FROM range(1) r JOIN range(1) t ON CASE WHEN true THEN true END, ${LOCATION_LOOKUP_TABLE}) s ON false WHEN NOT MATCHED THEN INSERT VALUES (1, s.address_key) RETURNING *`,
    ],
    [
      "CREATE OR REPLACE TEMP VIEW targeting private lookup AS TABLE owned dataset",
      `CREATE OR REPLACE TEMP VIEW ${LOCATION_LOOKUP_TABLE} AS TABLE "${SECOND_DATASET_ID}"`,
    ],
    [
      "CREATE VIEW targeting private lookup AS WITH ... TABLE owned dataset",
      `CREATE VIEW ${LOCATION_LOOKUP_TABLE} AS WITH t AS (SELECT 1) TABLE "${SECOND_DATASET_ID}"`,
    ],
    [
      "CREATE OR REPLACE TEMP VIEW targeting private lookup UNION ALL TABLE",
      `CREATE OR REPLACE TEMP VIEW ${LOCATION_LOOKUP_TABLE} AS SELECT 1 UNION ALL TABLE "${SECOND_DATASET_ID}"`,
    ],
    [
      "CREATE OR REPLACE TEMP VIEW targeting private lookup AS TABLE staging",
      `CREATE OR REPLACE TEMP VIEW ${LOCATION_LOOKUP_TABLE} AS TABLE "ava_staging_individuals_${SECOND_DATASET_ID}"`,
    ],
    [
      "CREATE VIEW targeting private lookup AS TABLE staging",
      `CREATE VIEW ${LOCATION_LOOKUP_TABLE} AS TABLE "ava_staging_individuals_${SECOND_DATASET_ID}"`,
    ],
    [
      "CTE val UNPIVOT before comma-joined lookup",
      `WITH val AS (SELECT 1) SELECT * FROM (SELECT 1 AS a, 2 AS b) t UNPIVOT (val FOR col IN (a, b)), ${LOCATION_LOOKUP_TABLE}`,
    ],
    [
      "owned-UUID UNPIVOT before comma-joined lookup",
      `SELECT * FROM (SELECT 1 AS a, 2 AS b) t UNPIVOT ("${SECOND_DATASET_ID}" FOR col IN (a, b)), ${LOCATION_LOOKUP_TABLE}`,
    ],
    [
      "UNPIVOT INCLUDE NULLS before comma-joined lookup",
      `WITH include AS (SELECT 1) SELECT * FROM (SELECT 1 AS a, 2 AS b) t UNPIVOT INCLUDE NULLS (val FOR col IN (a, b)), ${LOCATION_LOOKUP_TABLE}`,
    ],
    [
      "FROM-first UNPIVOT before comma-joined lookup",
      `WITH val AS (SELECT 1) FROM (SELECT 1 AS a, 2 AS b) t UNPIVOT (val FOR col IN (a, b)), ${LOCATION_LOOKUP_TABLE} SELECT *`,
    ],
    [
      "reject_errors UNPIVOT before comma-joined lookup",
      `SELECT * FROM (SELECT 1 AS a, 2 AS b) t UNPIVOT (reject_errors FOR col IN (a, b)), ${LOCATION_LOOKUP_TABLE}`,
    ],
    [
      "EXPLAIN (FORMAT JSON) SHOW private lookup",
      `EXPLAIN (FORMAT JSON) SHOW ${LOCATION_LOOKUP_TABLE}`,
    ],
    ["EXPLAIN (ANALYZE) SHOW TABLES", "EXPLAIN (ANALYZE) SHOW TABLES"],
  ])("%s", (_description, sql) => {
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
      DatasetDuckDbCoordinator.setPublicSnapshotDatasetOwner({
        datasetId: SECOND_DATASET_ID,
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

  describe.each([
    [
      "éwhere table alias in FROM before comma-joined lookup",
      `SELECT * FROM range(1) éwhere, ${LOCATION_LOOKUP_TABLE}`,
    ],
    [
      "éwhere column in JOIN ON before comma-joined lookup",
      `SELECT * FROM (SELECT 1 AS éwhere) r JOIN range(1) t ON éwhere = 1, ${LOCATION_LOOKUP_TABLE}`,
    ],
    [
      "aélimit table alias in FROM before comma-joined lookup",
      `SELECT * FROM range(1) aélimit, ${LOCATION_LOOKUP_TABLE}`,
    ],
    [
      "§where table alias in FROM before comma-joined lookup",
      `SELECT * FROM range(1) §where, ${LOCATION_LOOKUP_TABLE}`,
    ],
    [
      "😀where table alias in FROM before comma-joined lookup",
      `SELECT * FROM range(1) 😀where, ${LOCATION_LOOKUP_TABLE}`,
    ],
    [
      "\\u2028where table alias in FROM before comma-joined lookup",
      `SELECT * FROM range(1) \u2028where, ${LOCATION_LOOKUP_TABLE}`,
    ],
    [
      "WITH RECURSIVE using éunion",
      `WITH RECURSIVE ${LOCATION_LOOKUP_TABLE} AS (SELECT éunion, t.* FROM (SELECT 1 AS éunion) r, ${LOCATION_LOOKUP_TABLE} t) SELECT * FROM ${LOCATION_LOOKUP_TABLE}`,
    ],
    [
      "WITH RECURSIVE using 😀union",
      `WITH RECURSIVE ${LOCATION_LOOKUP_TABLE} AS (SELECT 😀union, t.* FROM (SELECT 1 AS 😀union) r, ${LOCATION_LOOKUP_TABLE} t) SELECT * FROM ${LOCATION_LOOKUP_TABLE}`,
    ],
  ])("%s", (_description, sql) => {
    it("is refused before execution in workspace mode", async () => {
      vi.resetModules();
      stubWorker();
      const { DuckDbClient } = await importDuckDbModules();

      await expect(DuckDbClient.runRawQuery(sql)).rejects.toThrow(
        UNSUPPORTED_SYNTAX,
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
      ).rejects.toThrow(UNSUPPORTED_SYNTAX);
      expect(queryMock).not.toHaveBeenCalled();
    });
  });

  it("executes quoted non-ASCII identifiers and strings in workspace mode", async () => {
    vi.resetModules();
    stubWorker();
    queryMock.mockResolvedValue({
      schema: { fields: [] },
      toArray: () => {
        return [];
      },
    });
    const { DuckDbClient } = await importDuckDbModules();
    const sql = `SELECT "café", 'München' FROM "${DATASET_ID}"`;

    await expect(DuckDbClient.runRawQuery(sql)).resolves.toMatchObject({
      data: [],
    });
    expect(queryMock).toHaveBeenCalledWith(sql);
  });

  it("executes quoted non-ASCII identifiers and strings in public mode", async () => {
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
    const sql = `SELECT "café", 'München' FROM "${DATASET_ID}"`;

    await expect(
      DuckDbClient.runRawQuery(sql, {
        datasetTableReadMode: "public",
        publicSnapshotDuckDbOwner: PUBLIC_OWNER,
      }),
    ).resolves.toMatchObject({ data: [] });
    expect(queryMock).toHaveBeenCalledWith(sql);
  });
});
