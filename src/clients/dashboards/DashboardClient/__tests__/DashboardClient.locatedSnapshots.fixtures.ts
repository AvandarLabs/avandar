/**
 * Mocks and fixture builders for located dashboard snapshot publication
 * tests. Snapshot helpers are imported after mocks register so every
 * client read uses the hoisted spies.
 */
import { createWebLogger } from "@avandar/logger";
import { Model } from "@avandar/models";
import { vi } from "vitest";
import {
  DASHBOARD,
  SNAPSHOT_REVISION,
  WORKSPACE_ID,
} from "@/clients/dashboards/DashboardClient/__tests__/dashboardTransitionConstants";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { DatasetSource } from "$/models/datasets/DatasetSource/DatasetSource";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { PreparedPublishSnapshot } from "@/clients/dashboards/DashboardClient/DashboardClient.types";

/** Secondary workspace ID used to verify workspace scoping in tests. */
export const OTHER_WORKSPACE_ID =
  "99999999-9999-4999-8999-999999999991" as Workspace.Id;
/** Default street column ID for located dataset snapshot fixtures. */
export const LOCATED_STREET_COLUMN_ID =
  "70000000-0000-4000-8000-000000000001" as DatasetColumn.Id;
/** Default latitude column ID for located dataset snapshot fixtures. */
export const LOCATED_LATITUDE_COLUMN_ID =
  "70000000-0000-4000-8000-000000000002" as DatasetColumn.Id;
/** Default longitude column ID for located dataset snapshot fixtures. */
export const LOCATED_LONGITUDE_COLUMN_ID =
  "70000000-0000-4000-8000-000000000003" as DatasetColumn.Id;
/** Default location match column ID for located dataset snapshot fixtures. */
export const LOCATED_MATCH_COLUMN_ID =
  "70000000-0000-4000-8000-000000000004" as DatasetColumn.Id;
/** Sentinel Parquet blob returned by the mocked workspace query session. */
export const QUERY_BLOB = new Blob(["workspace-query"]);
/** Sentinel Parquet blob returned by mocked upload storage downloads. */
export const UPLOAD_STORAGE_BLOB = new Blob(["stored-dataset-parquet"]);
/** Sentinel Parquet blob returned by mocked open-data storage downloads. */
export const OPEN_DATA_STORAGE_BLOB = new Blob(["open-data-storage-parquet"]);

/** Hoisted client spies shared by located snapshot publication tests. */
const {
  bindingGetAllMock,
  datasetColumnGetAllMock,
  datasetGetAllMock,
  downloadDatasetMock,
  geocodingBindingGetAllMock,
  localDatasetGetByIdMock,
  openDataDatasetGetOneMock,
  openDatasetDownloadMock,
  runQueryMock,
  uploadDatasetMock,
} = vi.hoisted(() => {
  return {
    bindingGetAllMock: vi.fn(),
    datasetColumnGetAllMock: vi.fn(),
    datasetGetAllMock: vi.fn(),
    downloadDatasetMock: vi.fn(),
    geocodingBindingGetAllMock: vi.fn(),
    localDatasetGetByIdMock: vi.fn(),
    openDataDatasetGetOneMock: vi.fn(),
    openDatasetDownloadMock: vi.fn(),
    runQueryMock: vi.fn(),
    uploadDatasetMock: vi.fn(),
  };
});

vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return { WorkspaceQuerySession: { runQuery: runQueryMock } };
});
vi.mock(
  "@/clients/storage/DatasetParquetStorageClient/DatasetParquetStorageClient",
  () => {
    return {
      DatasetParquetStorageClient: { downloadDataset: downloadDatasetMock },
    };
  },
);
vi.mock(
  "@/clients/storage/OpenDatasetParquetStorageClient/OpenDatasetParquetStorageClient",
  () => {
    return {
      OpenDatasetParquetStorageClient: { download: openDatasetDownloadMock },
    };
  },
);
vi.mock(
  "@/clients/storage/PublicDatasetParquetStorageClient/PublicDatasetParquetStorageClient",
  () => {
    return {
      PublicDatasetParquetStorageClient: { uploadDataset: uploadDatasetMock },
    };
  },
);
vi.mock("@/clients/datasets/LocalDatasetClient/LocalDatasetClient", () => {
  return { LocalDatasetClient: { getById: localDatasetGetByIdMock } };
});
vi.mock("@/clients/datasets/source-datasets/OpenDataDatasetClient", () => {
  return { OpenDataDatasetClient: { getOne: openDataDatasetGetOneMock } };
});
vi.mock("@/clients/datasets/source-datasets/VirtualDatasetClient", () => {
  return {
    VirtualDatasetClient: {
      getClientName: () => {
        return "VirtualDatasetClient";
      },
      getOne: vi.fn().mockResolvedValue({ rawSql: "SELECT 1 AS one" }),
    },
  };
});
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return { DatasetClient: { getAll: datasetGetAllMock } };
});
vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return { DatasetColumnClient: { getAll: datasetColumnGetAllMock } };
});
vi.mock("@/clients/dataDictionaries/DictionaryBindingClient", () => {
  return { DictionaryBindingClient: { getAll: bindingGetAllMock } };
});
vi.mock(
  "@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient",
  () => {
    return {
      DatasetGeocodingBindingClient: { getAll: geocodingBindingGetAllMock },
    };
  },
);
vi.mock("@/utils/notifications/notify", () => {
  return { notifyError: vi.fn() };
});

/** Notes a publish's access. Loaded after hoisted client mocks register. */
export const { capturePublishAccess } =
  await import("@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/capturePublishAccess");

/** Snapshot publish helpers loaded after hoisted client mocks register. */
export const { preparePublishSnapshot, uploadPreparedSnapshots } =
  await import("@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardPublishSnapshots/dashboardPublishSnapshots");

/** Column options used by located snapshot test fixtures. */
export type LocatedFixtureColumnOptions = {
  columnIdx: number;
  dataType?: DatasetColumn.T["dataType"];
  datasetId: Dataset.Id;
  detectedDataType?: DatasetColumn.T["detectedDataType"];
  id: string;
  name: string;
  workspaceId?: Workspace.Id;
};

/** Resets every hoisted mock to its default unlocated publish baseline. */
export function resetLocatedSnapshotMocks(): void {
  vi.clearAllMocks();
  bindingGetAllMock.mockResolvedValue([]);
  geocodingBindingGetAllMock.mockResolvedValue([]);
  runQueryMock.mockResolvedValue(QUERY_BLOB);
  downloadDatasetMock.mockResolvedValue(UPLOAD_STORAGE_BLOB);
  localDatasetGetByIdMock.mockResolvedValue(undefined);
  openDataDatasetGetOneMock.mockResolvedValue({
    catalogListingId: "listing-1",
  });
  openDatasetDownloadMock.mockResolvedValue(OPEN_DATA_STORAGE_BLOB);
  uploadDatasetMock.mockResolvedValue(undefined);
}

/** Builds a dataset model for snapshot publication tests. */
export function makeSnapshotDataset(
  options: Readonly<{
    datasetId: Dataset.Id;
    sourceType: DatasetSource.SourceType;
    workspaceId?: Workspace.Id;
  }>,
): Dataset.T {
  return Model.make("Dataset", {
    createdAt: "2026-08-14T00:00:00.000Z",
    dateOfLastSync: undefined,
    description: undefined,
    id: options.datasetId,
    isRestricted: false,
    name: `Dataset ${options.datasetId}`,
    sourceType: options.sourceType,
    ownerId: "55555555-5555-4555-8555-555555555555" as Dataset.T["ownerId"],
    ownerProfileId:
      "66666666-6666-4666-8666-666666666666" as Dataset.T["ownerProfileId"],
    workspaceId: options.workspaceId ?? WORKSPACE_ID,
    updatedAt: "2026-08-14T00:00:00.000Z",
  });
}

/** Builds a dataset column model for snapshot publication tests. */
export function makeSnapshotColumn(
  options: Readonly<LocatedFixtureColumnOptions>,
): DatasetColumn.T {
  return Model.make("DatasetColumn", {
    columnIdx: options.columnIdx,
    createdAt: "2026-08-14T00:00:00.000Z",
    dataType: options.dataType ?? "varchar",
    datasetId: options.datasetId,
    description: undefined,
    detectedDataType: options.detectedDataType ?? "VARCHAR",
    id: options.id as DatasetColumn.Id,
    name: options.name,
    originalDataType: options.detectedDataType ?? "VARCHAR",
    originalName: options.name,
    updatedAt: "2026-08-14T00:00:00.000Z",
    workspaceId: options.workspaceId ?? WORKSPACE_ID,
  });
}

/** Optional display-name overrides for generated located output columns. */
export type LocatedOutputNameOverrides = Readonly<{
  latitude?: string;
  longitude?: string;
  locationMatch?: string;
}>;

/** Options for building a `DatasetGeocodingBinding.T` snapshot fixture. */
export type SnapshotLocationBindingOptions = Readonly<{
  datasetId: Dataset.Id;
  id?: DatasetGeocodingBinding.Id;
  latitudeColumnId?: DatasetColumn.Id;
  longitudeColumnId?: DatasetColumn.Id;
  matchColumnId?: DatasetColumn.Id;
  workspaceId?: Workspace.Id;
}>;

/** Builds a valid `DatasetGeocodingBinding.T` model for publish tests. */
export function makeSnapshotLocationBinding(
  options: SnapshotLocationBindingOptions,
): DatasetGeocodingBinding.T {
  return Model.make("DatasetGeocodingBinding", {
    addressColumnIds: [LOCATED_STREET_COLUMN_ID],
    consentedAt: "2026-08-14T00:00:00.000Z",
    consentedBy: "55555555-5555-4555-8555-555555555555" as User.Id,
    countryCode: "gb",
    createdAt: "2026-08-14T00:00:00.000Z",
    datasetId: options.datasetId,
    id:
      options.id ??
      ("80000000-0000-4000-8000-000000000001" as DatasetGeocodingBinding.Id),
    language: "en",
    latitudeColumnId: options.latitudeColumnId ?? LOCATED_LATITUDE_COLUMN_ID,
    longitudeColumnId: options.longitudeColumnId ?? LOCATED_LONGITUDE_COLUMN_ID,
    matchColumnId: options.matchColumnId ?? LOCATED_MATCH_COLUMN_ID,
    updatedAt: "2026-08-14T00:00:00.000Z",
    workspaceId: options.workspaceId ?? WORKSPACE_ID,
  });
}

/** Builds an address column plus its three bound location columns. */
export function makeLocatedDatasetColumns(
  options: Readonly<{
    datasetId: Dataset.Id;
    outputNames?: LocatedOutputNameOverrides;
    workspaceId?: Workspace.Id;
  }>,
): DatasetColumn.T[] {
  const { datasetId, outputNames, workspaceId } = options;
  return [
    makeSnapshotColumn({
      columnIdx: 0,
      datasetId,
      id: LOCATED_STREET_COLUMN_ID,
      name: "street",
      workspaceId,
    }),
    makeSnapshotColumn({
      columnIdx: 1,
      dataType: "double",
      datasetId,
      detectedDataType: "DOUBLE",
      id: LOCATED_LATITUDE_COLUMN_ID,
      name: outputNames?.latitude ?? "latitude",
      workspaceId,
    }),
    makeSnapshotColumn({
      columnIdx: 2,
      dataType: "double",
      datasetId,
      detectedDataType: "DOUBLE",
      id: LOCATED_LONGITUDE_COLUMN_ID,
      name: outputNames?.longitude ?? "longitude",
      workspaceId,
    }),
    makeSnapshotColumn({
      columnIdx: 3,
      datasetId,
      id: LOCATED_MATCH_COLUMN_ID,
      name: outputNames?.locationMatch ?? "location_match",
      workspaceId,
    }),
  ];
}

/** Builds a dashboard config containing one DataViz tile per query. */
export function makeDashboardForQueries(
  options: Readonly<{
    queries: readonly string[];
    workspaceId?: Workspace.Id;
  }>,
): Dashboard.T {
  return {
    ...DASHBOARD,
    workspaceId: options.workspaceId ?? WORKSPACE_ID,
    config: {
      root: {},
      content: options.queries.map((rawSql, queryIndex) => {
        return {
          type: "DataViz",
          props: { id: `tile-${queryIndex}`, nlQuery: { rawSql } },
        };
      }),
    },
  };
}

/** Prepares and uploads snapshots for one mocked dashboard publish pass. */
export async function prepareAndUploadSnapshots(
  options: Readonly<{
    dashboard: Dashboard.T;
    slices: PublishSettings.T["slices"];
  }>,
): Promise<PreparedPublishSnapshot> {
  const prepared = await preparePublishSnapshot({
    access: capturePublishAccess()(options.dashboard.workspaceId),
    dashboard: options.dashboard,
    settings: { version: 1, slices: options.slices },
    maps: [],
  });
  await uploadPreparedSnapshots({
    bucket: "published",
    dashboard: options.dashboard,
    logger: createWebLogger({ loggerName: "publish", enabled: false }),
    prepared,
    snapshotRevision: SNAPSHOT_REVISION,
    visibility: "public",
  });
  return prepared;
}

/** Seeds mocks for one located dataset with default columns and binding. */
export function seedSingleLocatedDataset(
  options: Readonly<{
    datasetId: Dataset.Id;
    sourceType?: DatasetSource.SourceType;
  }>,
): void {
  const { datasetId, sourceType = "csv_file" } = options;
  datasetGetAllMock.mockResolvedValue([
    makeSnapshotDataset({ datasetId, sourceType }),
  ]);
  datasetColumnGetAllMock.mockResolvedValue(
    makeLocatedDatasetColumns({ datasetId }),
  );
  geocodingBindingGetAllMock.mockResolvedValue([
    makeSnapshotLocationBinding({ datasetId }),
  ]);
}

/** Prepares and uploads an `all_columns` snapshot for one dataset. */
export function publishAllColumnsDataset(
  datasetId: Dataset.Id,
): Promise<PreparedPublishSnapshot> {
  return prepareAndUploadSnapshots({
    dashboard: makeDashboardForQueries({
      queries: [`SELECT * FROM "${datasetId}"`],
    }),
    slices: { [datasetId]: { mode: "all_columns" } },
  });
}

export {
  bindingGetAllMock,
  datasetColumnGetAllMock,
  datasetGetAllMock,
  downloadDatasetMock,
  geocodingBindingGetAllMock,
  localDatasetGetByIdMock,
  openDataDatasetGetOneMock,
  openDatasetDownloadMock,
  runQueryMock,
  uploadDatasetMock,
};
