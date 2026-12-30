import { beforeEach, describe, expect, it } from "vitest";
import {
  bindingGetAllMock,
  datasetColumnGetAllMock,
  datasetGetAllMock,
  downloadDatasetMock,
  geocodingBindingGetAllMock,
  localDatasetGetByIdMock,
  makeDashboardForQueries,
  makeLocatedDatasetColumns,
  makeSnapshotColumn,
  makeSnapshotDataset,
  OPEN_DATA_STORAGE_BLOB,
  openDatasetDownloadMock,
  OTHER_WORKSPACE_ID,
  prepareAndUploadSnapshots,
  preparePublishSnapshot,
  QUERY_BLOB,
  resetLocatedSnapshotMocks,
  runQueryMock,
  uploadDatasetMock,
} from "@/clients/dashboards/DashboardClient/__tests__/DashboardClient.locatedSnapshots.fixtures";
import {
  DATASET_IDS,
  WORKSPACE_ID,
} from "@/clients/dashboards/DashboardClient/__tests__/dashboardTransitionConstants";

beforeEach(() => {
  resetLocatedSnapshotMocks();
});

describe("publishing located dashboard snapshots", () => {
  it.each(["csv_file", "xlsx_file", "pdf_file"] as const)(
    "queries a located %s all_columns slice instead of copying storage",
    async (sourceType) => {
      const datasetId = DATASET_IDS[0];
      datasetGetAllMock.mockResolvedValue([
        makeSnapshotDataset({ datasetId, sourceType }),
      ]);
      datasetColumnGetAllMock.mockResolvedValue(
        makeLocatedDatasetColumns({ datasetId }),
      );
      geocodingBindingGetAllMock.mockResolvedValue([{ datasetId }]);

      const prepared = await prepareAndUploadSnapshots({
        dashboard: makeDashboardForQueries({
          queries: [`SELECT * FROM "${datasetId}"`],
        }),
        incomingPublishConfig: {
          slices: { [datasetId]: { mode: "all_columns" } },
        },
      });

      expect(prepared.datasetIdsWithColumnReplacements.has(datasetId)).toBe(
        true,
      );
      expect(prepared.columnsByDataset[datasetId]).toEqual([
        "street",
        "latitude",
        "longitude",
        "location_match",
      ]);
      expect(downloadDatasetMock).not.toHaveBeenCalled();
      expect(runQueryMock).toHaveBeenCalledWith(
        expect.objectContaining({
          returnType: "parquet",
          workspaceId: WORKSPACE_ID,
          rawSql: expect.stringContaining(`"${datasetId}"`),
        }),
      );
      expect(uploadDatasetMock).toHaveBeenCalledWith(
        expect.objectContaining({ datasetId, parquetBlob: QUERY_BLOB }),
      );
    },
  );

  it("queries a located open_data all_columns slice without downloading storage", async () => {
    const datasetId = DATASET_IDS[0];
    datasetGetAllMock.mockResolvedValue([
      makeSnapshotDataset({ datasetId, sourceType: "open_data" }),
    ]);
    datasetColumnGetAllMock.mockResolvedValue(
      makeLocatedDatasetColumns({ datasetId }),
    );
    geocodingBindingGetAllMock.mockResolvedValue([{ datasetId }]);

    const prepared = await prepareAndUploadSnapshots({
      dashboard: makeDashboardForQueries({
        queries: [`SELECT * FROM "${datasetId}"`],
      }),
      incomingPublishConfig: {
        slices: { [datasetId]: { mode: "all_columns" } },
      },
    });

    expect(prepared.datasetIdsWithColumnReplacements.has(datasetId)).toBe(true);
    expect(prepared.columnsByDataset[datasetId]).toEqual([
      "street",
      "latitude",
      "longitude",
      "location_match",
    ]);
    expect(openDatasetDownloadMock).not.toHaveBeenCalled();
    expect(localDatasetGetByIdMock).not.toHaveBeenCalled();
    expect(downloadDatasetMock).not.toHaveBeenCalled();
    expect(runQueryMock).toHaveBeenCalledWith(
      expect.objectContaining({
        returnType: "parquet",
        workspaceId: WORKSPACE_ID,
        rawSql: expect.stringContaining(`"${datasetId}"`),
      }),
    );
    expect(uploadDatasetMock).toHaveBeenCalledWith(
      expect.objectContaining({ datasetId, parquetBlob: QUERY_BLOB }),
    );
  });

  it("keeps ordinary open_data copies when no location settings exist", async () => {
    const datasetId = DATASET_IDS[0];
    datasetGetAllMock.mockResolvedValue([
      makeSnapshotDataset({ datasetId, sourceType: "open_data" }),
    ]);
    datasetColumnGetAllMock.mockResolvedValue([
      makeSnapshotColumn({
        columnIdx: 0,
        datasetId,
        id: "70000000-0000-4000-8000-000000000010",
        name: "street",
      }),
    ]);

    const prepared = await prepareAndUploadSnapshots({
      dashboard: makeDashboardForQueries({
        queries: [`SELECT * FROM "${datasetId}"`],
      }),
      incomingPublishConfig: {
        slices: { [datasetId]: { mode: "all_columns" } },
      },
    });

    expect(prepared.datasetIdsWithColumnReplacements.has(datasetId)).toBe(
      false,
    );
    expect(openDatasetDownloadMock).toHaveBeenCalledWith({
      catalogListingId: "listing-1",
    });
    expect(runQueryMock).not.toHaveBeenCalled();
    expect(uploadDatasetMock).toHaveBeenCalledWith(
      expect.objectContaining({
        datasetId,
        parquetBlob: OPEN_DATA_STORAGE_BLOB,
      }),
    );
  });

  it("unions located, converted, and retyped datasets while copying ordinary ones", async () => {
    const [locatedId, ordinaryId, convertedId, retypedId] = DATASET_IDS;
    datasetGetAllMock.mockResolvedValue([
      makeSnapshotDataset({ datasetId: locatedId, sourceType: "csv_file" }),
      makeSnapshotDataset({ datasetId: ordinaryId, sourceType: "csv_file" }),
      makeSnapshotDataset({ datasetId: convertedId, sourceType: "xlsx_file" }),
      makeSnapshotDataset({ datasetId: retypedId, sourceType: "pdf_file" }),
    ]);
    datasetColumnGetAllMock.mockResolvedValue([
      ...makeLocatedDatasetColumns({ datasetId: locatedId }),
      makeSnapshotColumn({
        columnIdx: 0,
        datasetId: ordinaryId,
        id: "70000000-0000-4000-8000-000000000011",
        name: "city",
      }),
      makeSnapshotColumn({
        columnIdx: 0,
        datasetId: convertedId,
        id: "70000000-0000-4000-8000-000000000012",
        name: "status",
      }),
      makeSnapshotColumn({
        columnIdx: 0,
        dataType: "double",
        datasetId: retypedId,
        detectedDataType: "BIGINT",
        id: "70000000-0000-4000-8000-000000000013",
        name: "amount",
      }),
    ]);
    bindingGetAllMock.mockResolvedValue([{ datasetId: convertedId }]);
    geocodingBindingGetAllMock.mockResolvedValue([{ datasetId: locatedId }]);

    const prepared = await prepareAndUploadSnapshots({
      dashboard: makeDashboardForQueries({
        queries: DATASET_IDS.map((datasetId) => {
          return `SELECT * FROM "${datasetId}"`;
        }),
      }),
      incomingPublishConfig: {
        slices: {
          [locatedId]: { mode: "all_columns" },
          [ordinaryId]: { mode: "all_columns" },
          [convertedId]: { mode: "all_columns" },
          [retypedId]: { mode: "all_columns" },
        },
      },
    });

    expect([...prepared.datasetIdsWithColumnReplacements].sort()).toEqual(
      [locatedId, convertedId, retypedId].sort(),
    );
    expect(downloadDatasetMock).toHaveBeenCalledTimes(1);
    expect(downloadDatasetMock).toHaveBeenCalledWith({
      workspaceId: WORKSPACE_ID,
      datasetId: ordinaryId,
      throwIfNotFound: true,
    });
    expect(runQueryMock).toHaveBeenCalledTimes(3);
  });

  it("filters location settings by dashboard workspace", async () => {
    const datasetId = DATASET_IDS[0];
    datasetGetAllMock.mockResolvedValueOnce([
      makeSnapshotDataset({
        datasetId,
        sourceType: "csv_file",
        workspaceId: OTHER_WORKSPACE_ID,
      }),
    ]);
    datasetColumnGetAllMock.mockResolvedValueOnce(
      makeLocatedDatasetColumns({
        datasetId,
        workspaceId: OTHER_WORKSPACE_ID,
      }),
    );
    geocodingBindingGetAllMock.mockResolvedValueOnce([{ datasetId }]);

    await preparePublishSnapshot({
      dashboard: makeDashboardForQueries({
        queries: [`SELECT * FROM "${datasetId}"`],
        workspaceId: OTHER_WORKSPACE_ID,
      }),
      incomingPublishConfig: undefined,
    });

    expect(geocodingBindingGetAllMock).toHaveBeenCalledWith({
      where: {
        dataset_id: { in: [datasetId] },
        workspace_id: { eq: OTHER_WORKSPACE_ID },
      },
    });
  });

  it("short-circuits location settings reads for empty dashboards", async () => {
    const emptyPrepared = await preparePublishSnapshot({
      dashboard: makeDashboardForQueries({
        queries: [],
        workspaceId: OTHER_WORKSPACE_ID,
      }),
      incomingPublishConfig: undefined,
    });

    expect(emptyPrepared.datasetIds).toEqual([]);
    expect(geocodingBindingGetAllMock).not.toHaveBeenCalled();
  });

  it("prevents a blind Parquet copy when location settings cannot be read", async () => {
    const datasetId = DATASET_IDS[0];
    datasetGetAllMock.mockResolvedValue([
      makeSnapshotDataset({ datasetId, sourceType: "csv_file" }),
    ]);
    datasetColumnGetAllMock.mockResolvedValue(
      makeLocatedDatasetColumns({ datasetId }),
    );
    geocodingBindingGetAllMock.mockRejectedValueOnce(
      new Error("location settings read failed"),
    );

    await expect(
      prepareAndUploadSnapshots({
        dashboard: makeDashboardForQueries({
          queries: [`SELECT * FROM "${datasetId}"`],
        }),
        incomingPublishConfig: {
          slices: { [datasetId]: { mode: "all_columns" } },
        },
      }),
    ).rejects.toThrow("location settings read failed");

    expect(downloadDatasetMock).not.toHaveBeenCalled();
    expect(openDatasetDownloadMock).not.toHaveBeenCalled();
    expect(localDatasetGetByIdMock).not.toHaveBeenCalled();
    expect(runQueryMock).not.toHaveBeenCalled();
    expect(uploadDatasetMock).not.toHaveBeenCalled();
  });

  it("retains display location columns in narrowed queried and custom slices", async () => {
    const datasetId = DATASET_IDS[0];
    datasetGetAllMock.mockResolvedValue([
      makeSnapshotDataset({ datasetId, sourceType: "csv_file" }),
    ]);
    datasetColumnGetAllMock.mockResolvedValue(
      makeLocatedDatasetColumns({ datasetId }),
    );
    geocodingBindingGetAllMock.mockResolvedValue([{ datasetId }]);

    await prepareAndUploadSnapshots({
      dashboard: makeDashboardForQueries({
        queries: [`SELECT street, latitude FROM "${datasetId}"`],
      }),
      incomingPublishConfig: {
        slices: { [datasetId]: { mode: "queried" } },
      },
    });

    expect(downloadDatasetMock).not.toHaveBeenCalled();
    expect(runQueryMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        returnType: "parquet",
        rawSql: `SELECT "street", "latitude" FROM (SELECT * FROM "${datasetId}") AS _ava_slice`,
      }),
    );

    await prepareAndUploadSnapshots({
      dashboard: makeDashboardForQueries({
        queries: [`SELECT street FROM "${datasetId}"`],
      }),
      incomingPublishConfig: {
        slices: {
          [datasetId]: {
            mode: "custom",
            columns: ["street", "latitude", "location_match"],
            rowFilters: [],
          },
        },
      },
    });

    expect(downloadDatasetMock).not.toHaveBeenCalled();
    expect(runQueryMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        returnType: "parquet",
        rawSql: `SELECT "street", "latitude", "location_match" FROM (SELECT * FROM "${datasetId}") AS _ava_slice`,
      }),
    );
  });
});
