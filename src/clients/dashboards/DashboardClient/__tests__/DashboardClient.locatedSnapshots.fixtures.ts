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
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetSource } from "$/models/datasets/DatasetSource/DatasetSource";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { PreparedPublishSnapshot } from "@/clients/dashboards/DashboardClient/DashboardClient.types";
import type { PublishSliceConfig } from "@/models/Dashboard/PublishSliceConfig/PublishSliceConfig";

/** Secondary workspace ID used to verify workspace scoping in tests. */
export const OTHER_WORKSPACE_ID =
  "99999999-9999-4999-8999-999999999991" as Workspace.Id;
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

/** Snapshot publish helpers loaded after hoisted client mocks register. */
export const { preparePublishSnapshot, uploadPreparedSnapshots } =
  await import("@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardPublishSnapshots");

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

/** Builds an address column plus its three bound location columns. */
export function makeLocatedDatasetColumns(
  options: Readonly<{
    datasetId: Dataset.Id;
    workspaceId?: Workspace.Id;
  }>,
): DatasetColumn.T[] {
  const { datasetId, workspaceId } = options;
  return [
    makeSnapshotColumn({
      columnIdx: 0,
      datasetId,
      id: "70000000-0000-4000-8000-000000000001",
      name: "street",
      workspaceId,
    }),
    makeSnapshotColumn({
      columnIdx: 1,
      dataType: "double",
      datasetId,
      detectedDataType: "DOUBLE",
      id: "70000000-0000-4000-8000-000000000002",
      name: "latitude",
      workspaceId,
    }),
    makeSnapshotColumn({
      columnIdx: 2,
      dataType: "double",
      datasetId,
      detectedDataType: "DOUBLE",
      id: "70000000-0000-4000-8000-000000000003",
      name: "longitude",
      workspaceId,
    }),
    makeSnapshotColumn({
      columnIdx: 3,
      datasetId,
      id: "70000000-0000-4000-8000-000000000004",
      name: "location_match",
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
    incomingPublishConfig: PublishSliceConfig.Dashboard;
  }>,
): Promise<PreparedPublishSnapshot> {
  const prepared = await preparePublishSnapshot(options);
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
