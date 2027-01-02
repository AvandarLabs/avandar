/**
 * Uploads, queries saved over them, and editable location answers for the
 * executed tests of saved query results.
 */

import { promiseMapSequential } from "@avandar/utils";
import {
  acquireMock,
  csvSourceGetAllMock,
  datasetColumnGetAllMock,
  datasetGetAllMock,
  foundLocationsGetAllByDatasetIdMock,
  locationSettingsGetByDatasetIdMock,
  VIRTUAL_DATASET_ID,
  virtualSourceGetAllMock,
} from "@/clients/__tests__/locationRefresh.executed.mocks";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import {
  FOUND_LOCATION_ID,
  LOCATED_DATASET_ID,
  LOCATED_PRINCIPAL_KEY,
  LOCATED_USER_ID,
  LOCATED_WORKSPACE_ID,
  makeFoundLocationForTest,
  makeLocatedColumnForTest,
  makeLocatedColumnsForTest,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { getScopeDependencies } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationScopeState";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { PrincipalKey } from "$/models/relations/RelationCacheKey/RelationCacheKey.types";
import type { RelationCachePort } from "$/models/relations/RelationCachePort/RelationCachePort.types";
import type { User } from "$/models/User/User";
import type { NodeDuckDbHarness } from "@/clients/__tests__/locationRefresh.executed.fixtures";
import type { IQueryMediator } from "@/clients/qetl/QueryMediator/QueryMediator";

/** An upload whose location settings the tests add, change and remove. */
export const UPLOAD_ID = LOCATED_DATASET_ID;
/** A second upload, read beside the first by a two-input query. */
export const SECOND_UPLOAD_ID =
  "22222222-2222-4222-8222-222222222278" as Dataset.Id;
/** A saved query over an upload. */
export const QUERY_ID = VIRTUAL_DATASET_ID;
/** A saved query over {@link QUERY_ID}. */
export const OUTER_QUERY_ID =
  "22222222-2222-4222-8222-222222222279" as Dataset.Id;

const ALL_IDS = [UPLOAD_ID, SECOND_UPLOAD_ID, QUERY_ID, OUTER_QUERY_ID];
const VIRTUAL_IDS: readonly string[] = [QUERY_ID, OUTER_QUERY_ID];
const LOCATION_OUTPUT_NAMES = ["latitude", "longitude", "location_match"];

/** The same address twice, so a join must keep repeated rows. */
const ROWS_SQL = `SELECT * FROM (VALUES
  (1, '123 Main St', 'Bogota'),
  (1, '123 Main St', 'Bogota')
) AS t(row_id, street, city)`;

type DatasetIdFilters = Readonly<{
  where?: {
    id?: { in?: readonly string[] };
    dataset_id?: { in?: readonly string[] };
  };
}>;

/** What the location and column catalogs answer right now. */
const catalog = {
  foundById: new Map<string, readonly GeocodedAddress.T[]>(),
  isReachable: true,
  settingsById: new Map<string, DatasetGeocodingBinding.T>(),
  sqlById: new Map<string, string>(),
};

function _assertReachable(): void {
  if (!catalog.isReachable) {
    throw new Error("The catalog is unreachable");
  }
}

function _getColumns(datasetId: Dataset.Id): DatasetColumn.T[] {
  const isLocated = catalog.settingsById.has(datasetId);
  return [
    makeLocatedColumnForTest({
      id: "33333333-3333-4333-8333-333333333309" as DatasetColumn.Id,
      datasetId,
      originalName: "row_id",
      name: "row_id",
      originalDataType: "INTEGER",
      detectedDataType: "INTEGER",
      dataType: "bigint",
      columnIdx: 0,
    }),
    ...makeLocatedColumnsForTest({ datasetId }).filter((column) => {
      return isLocated || !LOCATION_OUTPUT_NAMES.includes(column.name);
    }),
  ];
}

function _configureCatalogMocks(): void {
  datasetGetAllMock.mockImplementation(async (filters?: DatasetIdFilters) => {
    return (filters?.where?.id?.in ?? []).map((id) => {
      return {
        id,
        name: "dataset",
        sourceType: VIRTUAL_IDS.includes(id) ? "virtual" : "csv_file",
        workspaceId: LOCATED_WORKSPACE_ID,
      };
    });
  });
  csvSourceGetAllMock.mockImplementation(async (filters?: DatasetIdFilters) => {
    return (filters?.where?.dataset_id?.in ?? []).map((datasetId) => {
      return { datasetId };
    });
  });
  virtualSourceGetAllMock.mockImplementation(
    async (filters?: DatasetIdFilters) => {
      return (filters?.where?.dataset_id?.in ?? []).flatMap((datasetId) => {
        const rawSql = catalog.sqlById.get(datasetId);
        return rawSql === undefined ? [] : [{ datasetId, rawSql }];
      });
    },
  );
  datasetColumnGetAllMock.mockImplementation(
    async (filters?: DatasetIdFilters) => {
      _assertReachable();
      return [UPLOAD_ID, SECOND_UPLOAD_ID].flatMap((datasetId) => {
        return filters?.where?.dataset_id?.in?.includes(datasetId)
          ? _getColumns(datasetId)
          : [];
      });
    },
  );
}

function _configureLocationMocks(): void {
  locationSettingsGetByDatasetIdMock.mockImplementation(
    async ({ datasetId }: Readonly<{ datasetId: string }>) => {
      _assertReachable();
      return catalog.settingsById.get(datasetId);
    },
  );
  foundLocationsGetAllByDatasetIdMock.mockImplementation(
    async ({ datasetId }: Readonly<{ datasetId: string }>) => {
      _assertReachable();
      return [...(catalog.foundById.get(datasetId) ?? [])];
    },
  );
}

/** Restores two unlocated uploads and the two default saved queries. */
export function resetVirtualSourceCatalog(harness: NodeDuckDbHarness): void {
  catalog.foundById.clear();
  catalog.settingsById.clear();
  catalog.isReachable = true;
  catalog.sqlById.clear();
  catalog.sqlById.set(QUERY_ID, `SELECT * FROM "${UPLOAD_ID}"`);
  catalog.sqlById.set(OUTER_QUERY_ID, `SELECT * FROM "${QUERY_ID}"`);
  _configureCatalogMocks();
  _configureLocationMocks();
  acquireMock.mockImplementation(async () => {
    return {
      parquetBlob: await harness.writeParquetBlobFromSql(ROWS_SQL),
      sourceVersion: undefined,
      maxAgeMs: undefined,
    };
  });
}

/** Saves another definition for the query the tests run over uploads. */
export function setSavedQuerySql(rawSql: string): void {
  catalog.sqlById.set(QUERY_ID, rawSql);
}

/** Tells every cached catalog answer it is out of date, as an edit does. */
async function _invalidateCatalogAnswers(): Promise<void> {
  await getScopeDependencies().queryClient.invalidateQueries();
}

/** One match for the uploads' repeated address. */
export function makeMatch(
  overrides: Readonly<Partial<GeocodedAddress.T>> = {},
): GeocodedAddress.T {
  return makeFoundLocationForTest({
    id: FOUND_LOCATION_ID,
    addressKey: "123 main st, bogota",
    addressText: "123 Main St, Bogota",
    latitude: 40,
    longitude: -73,
    precision: "address",
    source: "provider",
    ...overrides,
  });
}

/** The same match after a person moved it by hand. */
export function makeEditedMatch(datasetId: Dataset.Id): GeocodedAddress.T {
  return makeMatch({
    datasetId,
    latitude: 41,
    longitude: -74,
    source: "manual",
    precision: undefined,
    matchedLevel: undefined,
    confidence: undefined,
    updatedAt: "2026-12-20T12:00:00.000Z",
  });
}

/**
 * Gives an upload location settings and these matches on the server, leaving
 * every cached answer as it is.
 */
export function saveLocationsOnServer(
  options: Readonly<{
    datasetId: Dataset.Id;
    matches: readonly GeocodedAddress.T[];
  }>,
): void {
  catalog.settingsById.set(
    options.datasetId,
    makeLocationSettingsForTest({ datasetId: options.datasetId }),
  );
  catalog.foundById.set(options.datasetId, options.matches);
}

/** Gives an upload location settings and these matches. */
export async function publishLocations(
  options: Readonly<{
    datasetId: Dataset.Id;
    matches: readonly GeocodedAddress.T[];
  }>,
): Promise<void> {
  saveLocationsOnServer(options);
  await _invalidateCatalogAnswers();
}

/** Replaces an upload's matches, leaving every other catalog answer current. */
export async function editMatches(
  options: Readonly<{
    datasetId: Dataset.Id;
    matches: readonly GeocodedAddress.T[];
  }>,
): Promise<void> {
  catalog.foundById.set(options.datasetId, options.matches);
  await getScopeDependencies().queryClient.invalidateQueries({
    queryKey: ["GeocodedAddressClient"],
  });
}

/** Removes an upload's location settings and matches. */
export async function removeLocations(datasetId: Dataset.Id): Promise<void> {
  catalog.settingsById.delete(datasetId);
  catalog.foundById.delete(datasetId);
  await _invalidateCatalogAnswers();
}

/** Makes catalog reads fail, keeping or forgetting the cached answers. */
export function disconnectCatalog(
  options: Readonly<{ keepsCachedAnswers: boolean }>,
): void {
  catalog.isReachable = false;
  if (!options.keepsCachedAnswers) {
    getScopeDependencies().queryClient.clear();
  }
}

/** Makes catalog reads answer again. */
export async function reconnectCatalog(): Promise<void> {
  catalog.isReachable = true;
  await _invalidateCatalogAnswers();
}

/**
 * Forgets the loaded views of these datasets, or of all of them, so only the
 * storage tier can serve a query that needs one.
 */
export async function dropQueryableTier(
  harness: NodeDuckDbHarness,
  datasetIds: readonly Dataset.Id[] = ALL_IDS,
): Promise<void> {
  await DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
    datasetIds,
    operation: async (datasetDuckDbLease) => {
      await promiseMapSequential(datasetIds, async (datasetId) => {
        await harness.dropTableViewAndFile({
          tableOrViewName: datasetId,
          datasetDuckDbLease,
        });
        QueryableRelationColumns.forget(datasetId);
      });
    },
  });
}

/** Creates a workspace mediator that reads every dataset its SQL names. */
export async function createVirtualSourceMediator(
  options: Readonly<{
    relationCache: RelationCachePort;
    principalKey?: PrincipalKey;
    userId?: User.Id;
  }>,
): Promise<IQueryMediator> {
  const { QueryMediatorFactory } =
    await import("@/clients/qetl/QueryMediator/QueryMediator");
  return QueryMediatorFactory.create("QueryMediator", {
    state: {
      workspaceAuthorization: {
        userId: options.userId ?? LOCATED_USER_ID,
        workspaceId: LOCATED_WORKSPACE_ID,
        sessionGeneration: LocationReadScope.getSessionGeneration(),
        workspaceEpoch:
          LocationReadScope.getWorkspaceEpoch(LOCATED_WORKSPACE_ID),
      },
      getQueryDependencies: async (rawSql) => {
        return ALL_IDS.filter((datasetId) => {
          return rawSql.includes(datasetId);
        });
      },
      getDuckDbLeaseDatasetIds: async () => {
        return ALL_IDS;
      },
      relationCache: options.relationCache,
      principalKey: options.principalKey ?? LOCATED_PRINCIPAL_KEY,
    },
  });
}
