/** The catalog of two nested saved queries over one located upload. */

import {
  LOCATED_DATASET_ID,
  LOCATED_WORKSPACE_ID,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  csvSourceGetAllMock,
  datasetGetAllMock,
  EXTRA_LEASE_DATASET_ID,
  locationSettingsGetByDatasetIdMock,
  VIRTUAL_LOCATED_DATASET_ID,
  virtualSourceGetAllMock,
} from "@/clients/qetl/QueryMediator/__tests__/locationColumnsOnLoad.coverage.fixtures";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

/** The located upload the inner saved query reads. */
export const SOURCE_ID = LOCATED_DATASET_ID;
/** An upload without locations, read beside the outer saved query. */
export const SIBLING_ID = EXTRA_LEASE_DATASET_ID;
/** The saved query over {@link SOURCE_ID}. */
export const INNER_ID = VIRTUAL_LOCATED_DATASET_ID;
/** The saved query over {@link INNER_ID}. */
export const OUTER_ID = "22222222-2222-4222-8222-222222222266" as Dataset.Id;
/** Every dataset a query of these tests can lease. */
export const ALL_IDS = [SOURCE_ID, SIBLING_ID, INNER_ID, OUTER_ID];
/** The datasets whose rows come from saved SQL. */
export const SAVED_QUERY_IDS: readonly string[] = [INNER_ID, OUTER_ID];
/** Each saved query's SQL, by dataset id. */
export const SQL_BY_ID = new Map<string, string>([
  [INNER_ID, `SELECT "latitude" FROM "${SOURCE_ID}"`],
  [OUTER_ID, `SELECT * FROM "${INNER_ID}"`],
]);

function _getNamedIds(filters: unknown): string[] {
  const text = JSON.stringify(filters ?? {});
  return ALL_IDS.filter((id) => {
    return text.includes(id);
  });
}

/** Answers catalog reads for the datasets above, with one located upload. */
export function mockSavedQueryCatalog(): void {
  datasetGetAllMock.mockImplementation(async (filters: unknown) => {
    return _getNamedIds(filters).map((id) => {
      return {
        id,
        name: "dataset",
        sourceType: SAVED_QUERY_IDS.includes(id) ? "virtual" : "csv_file",
        workspaceId: LOCATED_WORKSPACE_ID,
      };
    });
  });
  csvSourceGetAllMock.mockImplementation(async (filters: unknown) => {
    return _getNamedIds(filters).map((datasetId) => {
      return { datasetId };
    });
  });
  virtualSourceGetAllMock.mockImplementation(async (filters: unknown) => {
    return _getNamedIds(filters).flatMap((datasetId) => {
      const rawSql = SQL_BY_ID.get(datasetId);
      return rawSql === undefined ? [] : [{ datasetId, rawSql }];
    });
  });
  locationSettingsGetByDatasetIdMock.mockImplementation(
    async ({ datasetId }: Readonly<{ datasetId: string }>) => {
      return datasetId === SOURCE_ID
        ? makeLocationSettingsForTest()
        : undefined;
    },
  );
}
