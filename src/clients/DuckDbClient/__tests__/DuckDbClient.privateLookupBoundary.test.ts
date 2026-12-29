/**
 * Pins that DuckDbClient refuses expression, set-operator, and CTE-header
 * bypasses targeting private location lookup tables before execution in both
 * workspace and public modes.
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
});
