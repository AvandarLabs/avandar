import { createWebLogger } from "@avandar/logger";
import { Model } from "@avandar/models";
import { objectEntries, objectKeys } from "@avandar/utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  DASHBOARD,
  DATASET_IDS,
  SNAPSHOT_REVISION,
  WORKSPACE_ID,
} from "@/clients/dashboards/DashboardClient/__tests__/dashboardTransitionConstants";
import {
  preparePublishSnapshot,
  uploadPreparedSnapshots,
} from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardPublishSnapshots/dashboardPublishSnapshots";
import type { PublishDatasetPlan } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { DatasetSource } from "$/models/datasets/DatasetSource/DatasetSource";
import type { User } from "$/models/User/User";

/** Where a published `all_columns` snapshot's rows come from. */
type SnapshotRowsOrigin =
  | "workspace-query"
  | "stored-dataset-parquet"
  | "open-data-parquet";

/**
 * Every source type must say where its `all_columns` snapshot comes from, so
 * adding a source type without deciding fails the type-check. A source with
 * no stored parquet in Storage (it is acquired live) must take the
 * workspace query, which reads its rows the same way a dashboard widget
 * does.
 */
const EXPECTED_ORIGIN_BY_SOURCE_TYPE: Record<
  DatasetSource.SourceType,
  SnapshotRowsOrigin
> = {
  csv_file: "stored-dataset-parquet",
  google_sheets: "workspace-query",
  open_data: "open-data-parquet",
  pdf_file: "stored-dataset-parquet",
  postgres_table: "workspace-query",
  virtual: "workspace-query",
  xlsx_file: "stored-dataset-parquet",
};

const DATASET_ID = DATASET_IDS[0];

const {
  bindingGetAllMock,
  datasetColumnGetAllMock,
  datasetGetAllMock,
  downloadDatasetMock,
  geocodingBindingGetAllMock,
  localDatasetGetByIdMock,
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
    runQueryMock: vi.fn(),
    uploadDatasetMock: vi.fn(),
  };
});

const BLOB_BY_ORIGIN: Record<SnapshotRowsOrigin, Blob> = {
  "workspace-query": new Blob(["workspace-query"]),
  "stored-dataset-parquet": new Blob(["stored-dataset-parquet"]),
  "open-data-parquet": new Blob(["open-data-parquet"]),
};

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

function _makeDataset(sourceType: DatasetSource.SourceType): Dataset.T {
  return Model.make("Dataset", {
    createdAt: "2026-08-14T00:00:00.000Z",
    dateOfLastSync: undefined,
    description: undefined,
    id: DATASET_ID,
    isRestricted: false,
    name: `A ${sourceType} dataset`,
    sourceType,
    ownerId: "55555555-5555-4555-8555-555555555555" as Dataset.T["ownerId"],
    ownerProfileId:
      "66666666-6666-4666-8666-666666666666" as Dataset.T["ownerProfileId"],
    workspaceId: WORKSPACE_ID,
    updatedAt: "2026-08-14T00:00:00.000Z",
  });
}

/**
 * A catalog row for the `population` column, stored under its original
 * header unless `name` says the user renamed it.
 */
function _makeColumn(name: string): DatasetColumn.T {
  return Model.make("DatasetColumn", {
    columnIdx: 0,
    createdAt: "2026-08-14T00:00:00.000Z",
    dataType: "bigint",
    datasetId: DATASET_ID,
    description: undefined,
    detectedDataType: "BIGINT",
    id: "77777777-7777-4777-8777-777777777777" as DatasetColumn.Id,
    name,
    originalDataType: "BIGINT",
    originalName: "population",
    updatedAt: "2026-08-14T00:00:00.000Z",
    workspaceId: WORKSPACE_ID,
  });
}

async function _publishWholeDataset({
  sourceType,
  datasetIdsWithColumnReplacements = new Set(),
  requiredLocationOutputsByDatasetId = {},
  columns = "all",
  hasPlan = true,
}: {
  sourceType: DatasetSource.SourceType;
  datasetIdsWithColumnReplacements?: ReadonlySet<Dataset.Id>;
  requiredLocationOutputsByDatasetId?: Readonly<
    Record<string, readonly string[]>
  >;
  columns?: PublishDatasetPlan["columns"];
  hasPlan?: boolean;
}): Promise<void> {
  const datasetPlan: PublishDatasetPlan = {
    datasetId: DATASET_ID,
    columns,
    rowFilters: [],
    usedBy: [],
  };
  await uploadPreparedSnapshots({
    bucket: "published",
    dashboard: DASHBOARD,
    logger: createWebLogger({ loggerName: "publish", enabled: false }),
    prepared: {
      plan: { datasets: [datasetPlan], blockers: [], warnings: [] },
      datasetIdsWithColumnReplacements,
      datasets: [_makeDataset(sourceType)],
      datasetIds: [DATASET_ID],
      slices: { [DATASET_ID]: { mode: "all_columns" } },
      plansByDataset: new Map(hasPlan ? [[DATASET_ID, datasetPlan]] : []),
      requiredLocationOutputsByDatasetId,
    },
    snapshotRevision: SNAPSHOT_REVISION,
    visibility: "public",
  });
}

/** The origin whose blob was uploaded as the snapshot, by identity. */
function _getUploadedOrigin(): SnapshotRowsOrigin | undefined {
  const uploadedBlob: unknown =
    uploadDatasetMock.mock.calls[0]?.[0]?.parquetBlob;
  return objectKeys(BLOB_BY_ORIGIN).find((origin) => {
    return BLOB_BY_ORIGIN[origin] === uploadedBlob;
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  bindingGetAllMock.mockResolvedValue([]);
  geocodingBindingGetAllMock.mockResolvedValue([]);
  runQueryMock.mockResolvedValue(BLOB_BY_ORIGIN["workspace-query"]);
  downloadDatasetMock.mockResolvedValue(
    BLOB_BY_ORIGIN["stored-dataset-parquet"],
  );
  localDatasetGetByIdMock.mockResolvedValue({
    parseStatus: "ready",
    parquetData: BLOB_BY_ORIGIN["open-data-parquet"],
  });
  uploadDatasetMock.mockResolvedValue(undefined);
});

describe("publishing a whole-dataset (all_columns) slice", () => {
  it("requires a dataset plan before acquiring or uploading its file", async () => {
    await expect(
      _publishWholeDataset({ sourceType: "csv_file", hasPlan: false }),
    ).rejects.toThrow(`publish plan for dataset ${DATASET_ID}`);

    expect(downloadDatasetMock).not.toHaveBeenCalled();
    expect(runQueryMock).not.toHaveBeenCalled();
    expect(uploadDatasetMock).not.toHaveBeenCalled();
  });

  it.each(objectEntries(EXPECTED_ORIGIN_BY_SOURCE_TYPE))(
    "publishes a %s dataset's rows from the %s",
    async (sourceType, expectedOrigin) => {
      await _publishWholeDataset({ sourceType });

      expect(_getUploadedOrigin()).toBe(expectedOrigin);
    },
  );

  it.each(["google_sheets", "postgres_table"] as const)(
    "reads a live %s dataset through the workspace query, never from Storage",
    async (sourceType) => {
      await _publishWholeDataset({ sourceType });

      expect(runQueryMock).toHaveBeenCalledWith(
        expect.objectContaining({
          returnType: "parquet",
          rawSql: expect.stringContaining(`"${DATASET_ID}"`),
        }),
      );
      expect(downloadDatasetMock).not.toHaveBeenCalled();
    },
  );
});

describe("publishing a whole-dataset slice of a renamed or retyped dataset", () => {
  it.each(["csv_file", "xlsx_file", "pdf_file", "open_data"] as const)(
    "publishes a %s dataset whose catalog renames or casts a column through the workspace query",
    async (sourceType) => {
      // The stored Parquet keeps the original headers and types, while every
      // query names the renamed, retyped columns. Copying the file would
      // publish a table those queries cannot read.
      await _publishWholeDataset({
        sourceType,
        datasetIdsWithColumnReplacements: new Set([DATASET_ID]),
      });

      expect(_getUploadedOrigin()).toBe("workspace-query");
    },
  );
});

describe("publishing a located dataset's whole-dataset slice", () => {
  const locationOutputs = ["latitude", "longitude", "location_match"];

  it("names the required location outputs when the whole dataset is published", async () => {
    await _publishWholeDataset({
      sourceType: "csv_file",
      datasetIdsWithColumnReplacements: new Set([DATASET_ID]),
      requiredLocationOutputsByDatasetId: { [DATASET_ID]: locationOutputs },
    });

    const outputs = `"latitude", "longitude", "location_match"`;
    expect(runQueryMock).toHaveBeenCalledWith(
      expect.objectContaining({
        rawSql: `SELECT * EXCLUDE (${outputs}), ${outputs} FROM (SELECT * FROM "${DATASET_ID}") AS _ava_slice`,
      }),
    );
    expect(downloadDatasetMock).not.toHaveBeenCalled();
  });

  it("leaves the location outputs out of an explicit column subset", async () => {
    await _publishWholeDataset({
      sourceType: "csv_file",
      datasetIdsWithColumnReplacements: new Set([DATASET_ID]),
      requiredLocationOutputsByDatasetId: { [DATASET_ID]: locationOutputs },
      columns: ["population"],
    });

    expect(runQueryMock).toHaveBeenCalledWith(
      expect.objectContaining({
        rawSql: `SELECT _ava_slice."population" FROM (SELECT * FROM "${DATASET_ID}") AS _ava_slice`,
      }),
    );
  });
});

describe("preparePublishSnapshot", () => {
  async function _prepareWithColumns(
    columns: readonly DatasetColumn.T[],
  ): Promise<ReadonlySet<Dataset.Id>> {
    datasetGetAllMock.mockResolvedValue([_makeDataset("csv_file")]);
    datasetColumnGetAllMock.mockResolvedValue([...columns]);
    const prepared = await preparePublishSnapshot({
      dashboard: {
        ...DASHBOARD,
        config: {
          root: {},
          content: [
            {
              type: "DataViz",
              props: {
                id: "tile",
                nlQuery: { rawSql: `SELECT * FROM "${DATASET_ID}"` },
              },
            },
          ],
        },
      },
      settings: { version: 1, slices: {} },
      maps: [],
    });
    return prepared.datasetIdsWithColumnReplacements;
  }

  function _prepareWithColumn(
    column: DatasetColumn.T,
  ): Promise<ReadonlySet<Dataset.Id>> {
    return _prepareWithColumns([column]);
  }

  it("marks a dataset whose catalog renames a column", async () => {
    const datasetIds = await _prepareWithColumn(_makeColumn("residents"));

    expect([...datasetIds]).toEqual([DATASET_ID]);
  });

  it("marks a dataset whose catalog casts a column to another type", async () => {
    const datasetIds = await _prepareWithColumn({
      ..._makeColumn("population"),
      dataType: "double",
    });

    expect([...datasetIds]).toEqual([DATASET_ID]);
  });

  it("does not mark a dataset whose columns keep their stored names and types", async () => {
    const datasetIds = await _prepareWithColumn(_makeColumn("population"));

    expect([...datasetIds]).toEqual([]);
  });

  it("marks a dataset with a converted column even when its stored type is unchanged", async () => {
    // Text codes decoded to text labels keep `varchar`, so only the binding
    // says the stored Parquet holds values the dashboard never shows.
    bindingGetAllMock.mockResolvedValue([{ datasetId: DATASET_ID }]);

    const datasetIds = await _prepareWithColumn(_makeColumn("population"));

    expect([...datasetIds]).toEqual([DATASET_ID]);
    expect(bindingGetAllMock).toHaveBeenCalledWith({
      where: {
        dataset_id: { in: [DATASET_ID] },
        mode: { eq: "convert" },
        workspace_id: { eq: WORKSPACE_ID },
      },
    });
  });

  it("marks a located dataset even when its stored columns are unchanged", async () => {
    const bindingId =
      "88888888-8888-4888-8888-888888888888" as DatasetGeocodingBinding.Id;
    const latId = "77777777-7777-4777-8777-777777777701" as DatasetColumn.Id;
    const lngId = "77777777-7777-4777-8777-777777777702" as DatasetColumn.Id;
    const matchId = "77777777-7777-4777-8777-777777777703" as DatasetColumn.Id;
    geocodingBindingGetAllMock.mockResolvedValue([
      Model.make("DatasetGeocodingBinding", {
        addressColumnIds: [_makeColumn("population").id],
        consentedAt: "2026-08-14T00:00:00.000Z",
        consentedBy: "55555555-5555-4555-8555-555555555555" as User.Id,
        countryCode: "gb",
        createdAt: "2026-08-14T00:00:00.000Z",
        datasetId: DATASET_ID,
        id: bindingId,
        language: "en",
        latitudeColumnId: latId,
        longitudeColumnId: lngId,
        matchColumnId: matchId,
        updatedAt: "2026-08-14T00:00:00.000Z",
        workspaceId: WORKSPACE_ID,
      }),
    ]);

    const datasetIds = await _prepareWithColumns([
      _makeColumn("population"),
      { ..._makeColumn("latitude"), id: latId, originalName: "latitude" },
      { ..._makeColumn("longitude"), id: lngId, originalName: "longitude" },
      {
        ..._makeColumn("location_match"),
        id: matchId,
        originalName: "location_match",
      },
    ]);

    expect([...datasetIds]).toEqual([DATASET_ID]);
    expect(geocodingBindingGetAllMock).toHaveBeenCalledWith({
      where: {
        dataset_id: { in: [DATASET_ID] },
        workspace_id: { eq: WORKSPACE_ID },
      },
    });
  });

  it("fails closed when location settings cannot be read", async () => {
    geocodingBindingGetAllMock.mockRejectedValueOnce(
      new Error("location settings unavailable"),
    );

    await expect(_prepareWithColumn(_makeColumn("population"))).rejects.toThrow(
      "location settings unavailable",
    );
  });
});
