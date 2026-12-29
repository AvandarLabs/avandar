/**
 * Integration tests verifying confirmed-unbound datasets preserve an undefined
 * base projection key during transient column-catalog outages: hitting warm
 * unbound renamed views, recording `UNREAD_PROJECTION_KEY` on cold loads, and
 * still retiring prior joined views.
 */

import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ACQUIRED_PARQUET_BLOB,
  createLocatedWorkspaceMediator,
  datasetColumnGetAllMock,
  dropTableViewAndFileMock,
  foundLocationsGetAllByDatasetIdMock,
  getTableOrViewNamesMock,
  loadParquetMock,
  locationSettingsGetByDatasetIdMock,
  resetLocatedCoverageTestState,
} from "@/clients/qetl/QueryMediator/__tests__/locationColumnsOnLoad.coverage.fixtures";
import {
  LOCATED_CITY_COLUMN_ID,
  LOCATED_DATASET_ID,
  LOCATED_PRINCIPAL_KEY,
  LOCATED_STREET_COLUMN_ID,
  makeLocatedColumnForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { UNREAD_PROJECTION_KEY } from "@/clients/qetl/QueryMediator/relationLoading/getColumnReplacementsFromColumns/getColumnReplacementsFromColumns";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { InMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";

const RENAMED_UNBOUND_COLUMNS: readonly DatasetColumn.T[] = [
  makeLocatedColumnForTest({
    id: LOCATED_STREET_COLUMN_ID,
    originalName: "street",
    name: "street_name",
    columnIdx: 0,
  }),
  makeLocatedColumnForTest({
    id: LOCATED_CITY_COLUMN_ID,
    originalName: "city",
    name: "city",
    columnIdx: 1,
  }),
];
const SELECT_STREET_NAME_SQL = [
  `SELECT "street_name"`,
  `FROM "${LOCATED_DATASET_ID}"`,
].join(" ");

let relationCache: InMemoryRelationCache;
let locationQueryClient: QueryClient;
let currentNow = 1_700_000_000_000;

async function _seedStorageAll(): Promise<void> {
  await relationCache.write({
    identity: {
      principal: LOCATED_PRINCIPAL_KEY,
      relation: { kind: "dataset", id: LOCATED_DATASET_ID },
      definition: undefined,
      sourceVersion: undefined,
    },
    columns: "all",
    payload: ACQUIRED_PARQUET_BLOB,
    staleAt: undefined,
  });
}

async function _createSingleDatasetMediator() {
  return await createLocatedWorkspaceMediator({
    relationCache,
    getQueryDependencies: async () => {
      return [LOCATED_DATASET_ID];
    },
  });
}

beforeEach(async () => {
  currentNow = 1_700_000_000_000;
  relationCache = resetLocatedCoverageTestState();
  locationQueryClient = new QueryClient({
    defaultOptions: {
      queries: { staleTime: 6 * 60 * 1000, retry: false },
    },
  });
  LocationReadScope.setDependenciesForTest({
    queryClient: locationQueryClient,
    duckDbClient: { dropTableViewAndFile: dropTableViewAndFileMock },
  });
  CatalogReads.setDependenciesForTest({
    queryClient: locationQueryClient,
    isOnline: () => {
      return true;
    },
  });
  vi.spyOn(Date, "now").mockImplementation(() => {
    return currentNow;
  });
  await _seedStorageAll();
});

afterEach(() => {
  vi.restoreAllMocks();
  locationQueryClient.clear();
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
});

describe("QueryMediator confirmed-unbound unread column fallback", () => {
  it("hits a warm unbound renamed view during a transient column read outage", async () => {
    locationSettingsGetByDatasetIdMock.mockResolvedValue(undefined);
    datasetColumnGetAllMock.mockResolvedValue([...RENAMED_UNBOUND_COLUMNS]);
    const mediator = await _createSingleDatasetMediator();

    await mediator.runQuery({ rawSql: SELECT_STREET_NAME_SQL });
    expect(loadParquetMock).toHaveBeenCalledTimes(1);
    expect(loadParquetMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        columnReplacements: {
          street: expect.objectContaining({ alias: "street_name" }),
        },
      }),
    );

    getTableOrViewNamesMock.mockResolvedValue([LOCATED_DATASET_ID]);
    vi.spyOn(CatalogReads, "readDatasetColumns").mockResolvedValueOnce(
      undefined,
    );

    await mediator.runQuery({ rawSql: SELECT_STREET_NAME_SQL });

    expect(loadParquetMock).toHaveBeenCalledTimes(1);
  });

  it("still misses and retires a prior joined view when settings reset to unbound and columns are unread", async () => {
    const mediator = await _createSingleDatasetMediator();
    await mediator.runQuery({
      rawSql: `SELECT "latitude" FROM "${LOCATED_DATASET_ID}"`,
    });
    expect(loadParquetMock).toHaveBeenCalledTimes(1);

    getTableOrViewNamesMock.mockResolvedValue([LOCATED_DATASET_ID]);
    locationSettingsGetByDatasetIdMock.mockResolvedValue(undefined);
    foundLocationsGetAllByDatasetIdMock.mockResolvedValue([]);
    currentNow += 7 * 60 * 1000;
    vi.spyOn(CatalogReads, "readDatasetColumns").mockResolvedValueOnce(
      undefined,
    );

    await mediator.runQuery({
      rawSql: `SELECT "street" FROM "${LOCATED_DATASET_ID}"`,
    });

    expect(loadParquetMock).toHaveBeenCalledTimes(2);
    const secondLoad = loadParquetMock.mock.calls[1]?.[0] as Record<
      string,
      unknown
    >;
    expect(Object.keys(secondLoad)).not.toContain("locationJoin");
    expect(
      QueryableRelationColumns.isProjectionCurrent({
        datasetId: LOCATED_DATASET_ID,
        projectionKey: UNREAD_PROJECTION_KEY,
      }),
    ).toBe(true);
  });

  it("records UNREAD_PROJECTION_KEY on a cold unbound load with unread columns and rebuilds when columns recover", async () => {
    locationSettingsGetByDatasetIdMock.mockResolvedValue(undefined);
    datasetColumnGetAllMock.mockRejectedValueOnce(new Error("columns outage"));
    const mediator = await _createSingleDatasetMediator();

    await mediator.runQuery({
      rawSql: `SELECT "street" FROM "${LOCATED_DATASET_ID}"`,
    });
    expect(loadParquetMock).toHaveBeenCalledTimes(1);
    expect(
      QueryableRelationColumns.isProjectionCurrent({
        datasetId: LOCATED_DATASET_ID,
        projectionKey: UNREAD_PROJECTION_KEY,
      }),
    ).toBe(true);

    getTableOrViewNamesMock.mockResolvedValue([LOCATED_DATASET_ID]);
    datasetColumnGetAllMock.mockResolvedValue([...RENAMED_UNBOUND_COLUMNS]);
    currentNow += 7 * 60 * 1000;

    await mediator.runQuery({ rawSql: SELECT_STREET_NAME_SQL });

    expect(loadParquetMock).toHaveBeenCalledTimes(2);
    expect(loadParquetMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        columnReplacements: {
          street: expect.objectContaining({ alias: "street_name" }),
        },
      }),
    );
  });
});
