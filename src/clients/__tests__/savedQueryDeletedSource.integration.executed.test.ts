/**
 * Saved queries whose stored rows were read from a dataset that has since left
 * the workspace, through the real query session, dependency check and native
 * DuckDB.
 */
import "fake-indexeddb/auto";
import { i18n } from "@lingui/core";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  _resetPublicationState,
  _withNativeDuckDb,
  DATASETS,
  harness,
  MIDDLE_ID,
  OUTER_ID,
  SIBLING_ID,
  sqlById,
} from "@/clients/__tests__/dashboardLocatedPublication.fixtures";
import { locatedPublicationMocks as mocks } from "@/clients/__tests__/dashboardLocatedPublication.mocks";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import {
  LOCATED_DATASET_ID,
  LOCATED_WORKSPACE_ID,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

const ALL_IDS = [LOCATED_DATASET_ID, SIBLING_ID, MIDDLE_ID, OUTER_ID];

async function _readRows(datasetId: Dataset.Id): Promise<unknown[]> {
  const result = await WorkspaceQuerySession.runQuery({
    workspaceId: LOCATED_WORKSPACE_ID,
    rawSql: `SELECT * FROM "${datasetId}"`,
  });
  return (result as { data: unknown[] }).data;
}

/** Empties DuckDB, as a page reload does, leaving only the stored copies. */
async function _reload(): Promise<void> {
  await DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
    datasetIds: ALL_IDS,
    operation: async (datasetDuckDbLease) => {
      for (const id of ALL_IDS) {
        await harness.dropTableViewAndFile({
          tableOrViewName: id,
          datasetDuckDbLease,
        });
        QueryableRelationColumns.forget(id);
      }
    },
  });
}

/** Removes a dataset from the list the workspace's server answers with. */
function _deleteDataset(deletedId: Dataset.Id): void {
  mocks.datasets.mockImplementation(
    async (filters?: { where?: { id?: { in?: readonly string[] } } }) => {
      return DATASETS.filter((dataset) => {
        return (
          dataset.id !== deletedId &&
          (!filters?.where?.id?.in || filters.where.id.in.includes(dataset.id))
        );
      });
    },
  );
  AvaQueryClient.clear();
}

beforeAll(() => {
  i18n.load("en", {});
  i18n.activate("en");
});
beforeEach(_resetPublicationState);
afterAll(async () => {
  AvaQueryClient.clear();
  await AvaDexie.DB.delete();
});

describe.each(["loaded views", "stored copies"])("with %s", (tier) => {
  describe.each(["located", "plain"])("and a %s dataset", (kind) => {
    beforeEach(() => {
      if (kind === "plain") {
        mocks.locationSettings.mockResolvedValue(undefined);
        mocks.locationSettingsList.mockResolvedValue([]);
      }
    });

    it.each([
      ["nested", OUTER_ID],
      ["direct", MIDDLE_ID],
    ])(
      "reads the current rows of a %s query repointed away from a deleted dataset",
      async (_, queriedId) => {
        await _withNativeDuckDb(async () => {
          await _readRows(queriedId);
          sqlById.set(MIDDLE_ID, `SELECT * FROM "${SIBLING_ID}"`);
          const epochBefore =
            LocationReadScope.getDatasetEpoch(LOCATED_DATASET_ID);
          _deleteDataset(LOCATED_DATASET_ID);

          for (let read = 0; read < 2; read += 1) {
            if (tier === "stored copies") {
              await _reload();
            }
            await expect(_readRows(queriedId)).resolves.toEqual([
              { name: "a" },
            ]);
          }
          // The dependency check still ends access to the deleted dataset.
          if (queriedId === OUTER_ID) {
            expect(
              LocationReadScope.getDatasetEpoch(LOCATED_DATASET_ID),
            ).toBeGreaterThan(epochBefore);
          }
        });
      },
    );

    it.each([
      ["nested", OUTER_ID],
      ["direct", MIDDLE_ID],
    ])(
      "refuses a %s query that still names a deleted dataset",
      async (_, queriedId) => {
        await _withNativeDuckDb(async () => {
          await _readRows(queriedId);
          _deleteDataset(LOCATED_DATASET_ID);

          for (let read = 0; read < 2; read += 1) {
            if (tier === "stored copies") {
              await _reload();
            }
            await expect(_readRows(queriedId)).rejects.toThrow(
              WorkspaceRelationsDeniedError,
            );
          }
        });
      },
    );
  });
});
