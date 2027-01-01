import { quoteSqlIdentifier } from "@avandar/utils/sql";
import { beforeEach, describe, expect, it } from "vitest";
import {
  bindingGetAllMock,
  capturePublishAccess,
  datasetColumnGetAllMock,
  datasetGetAllMock,
  downloadDatasetMock,
  geocodingBindingGetAllMock,
  localDatasetGetByIdMock,
  LOCATED_LATITUDE_COLUMN_ID,
  makeDashboardForQueries,
  makeLocatedDatasetColumns,
  makeSnapshotColumn,
  makeSnapshotDataset,
  makeSnapshotLocationBinding,
  OPEN_DATA_STORAGE_BLOB,
  openDatasetDownloadMock,
  OTHER_WORKSPACE_ID,
  prepareAndUploadSnapshots,
  preparePublishSnapshot,
  publishAllColumnsDataset,
  QUERY_BLOB,
  resetLocatedSnapshotMocks,
  runQueryMock,
  seedSingleLocatedDataset,
  uploadDatasetMock,
} from "@/clients/dashboards/DashboardClient/__tests__/DashboardClient.locatedSnapshots.fixtures";
import {
  DATASET_IDS,
  WORKSPACE_ID,
} from "@/clients/dashboards/DashboardClient/__tests__/dashboardTransitionConstants";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";

const MISSING_COLUMN_ID =
  "70000000-0000-4000-8000-000000000099" as DatasetColumn.Id;
const DEFAULT_LOCATED_OUTPUTS = [
  "latitude",
  "longitude",
  "location_match",
] as const;

function _expectedEnforcedStarSql(
  options: Readonly<{ datasetId: Dataset.Id; outputs?: readonly string[] }>,
): string {
  const cols = (options.outputs ?? DEFAULT_LOCATED_OUTPUTS)
    .map(quoteSqlIdentifier)
    .join(", ");
  return `SELECT * EXCLUDE (${cols}), ${cols} FROM (SELECT * FROM "${options.datasetId}") AS _ava_slice`;
}

beforeEach(() => {
  resetLocatedSnapshotMocks();
});

describe("publishing located dashboard snapshots", () => {
  it.each(["csv_file", "xlsx_file", "pdf_file"] as const)(
    "queries a located %s all_columns slice instead of copying storage",
    async (sourceType) => {
      const datasetId = DATASET_IDS[0];
      seedSingleLocatedDataset({ datasetId, sourceType });

      const prepared = await publishAllColumnsDataset(datasetId);

      expect(prepared.datasetIdsWithColumnReplacements.has(datasetId)).toBe(
        true,
      );
      expect(prepared.plansByDataset.get(datasetId)?.columns).toBe("all");
      expect(prepared.requiredLocationOutputsByDatasetId).toEqual({
        [datasetId]: [...DEFAULT_LOCATED_OUTPUTS],
      });
      expect(downloadDatasetMock).not.toHaveBeenCalled();
      expect(runQueryMock).toHaveBeenCalledWith(
        expect.objectContaining({
          returnType: "parquet",
          workspaceId: WORKSPACE_ID,
          rawSql: _expectedEnforcedStarSql({ datasetId }),
        }),
      );
      expect(uploadDatasetMock).toHaveBeenCalledWith(
        expect.objectContaining({ datasetId, parquetBlob: QUERY_BLOB }),
      );
    },
  );

  it("queries a located open_data all_columns slice without downloading storage", async () => {
    const datasetId = DATASET_IDS[0];
    seedSingleLocatedDataset({ datasetId, sourceType: "open_data" });

    const prepared = await publishAllColumnsDataset(datasetId);

    expect(prepared.datasetIdsWithColumnReplacements.has(datasetId)).toBe(true);
    expect(prepared.plansByDataset.get(datasetId)?.columns).toBe("all");
    expect(prepared.requiredLocationOutputsByDatasetId).toEqual({
      [datasetId]: [...DEFAULT_LOCATED_OUTPUTS],
    });
    expect(openDatasetDownloadMock).not.toHaveBeenCalled();
    expect(localDatasetGetByIdMock).not.toHaveBeenCalled();
    expect(downloadDatasetMock).not.toHaveBeenCalled();
    expect(runQueryMock).toHaveBeenCalledWith(
      expect.objectContaining({
        returnType: "parquet",
        workspaceId: WORKSPACE_ID,
        rawSql: _expectedEnforcedStarSql({ datasetId }),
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

    const prepared = await publishAllColumnsDataset(datasetId);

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
    geocodingBindingGetAllMock.mockResolvedValue([
      makeSnapshotLocationBinding({ datasetId: locatedId }),
    ]);

    const prepared = await prepareAndUploadSnapshots({
      dashboard: makeDashboardForQueries({
        queries: DATASET_IDS.map((datasetId) => {
          return `SELECT * FROM "${datasetId}"`;
        }),
      }),
      slices: Object.fromEntries(
        DATASET_IDS.map((datasetId) => {
          return [datasetId, { mode: "all_columns" as const }];
        }),
      ),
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

  it("filters location settings by dashboard workspace and short-circuits empty dashboards", async () => {
    const datasetId = DATASET_IDS[0];
    datasetGetAllMock.mockResolvedValueOnce([
      makeSnapshotDataset({
        datasetId,
        sourceType: "csv_file",
        workspaceId: OTHER_WORKSPACE_ID,
      }),
    ]);
    datasetColumnGetAllMock.mockResolvedValueOnce(
      makeLocatedDatasetColumns({ datasetId, workspaceId: OTHER_WORKSPACE_ID }),
    );
    geocodingBindingGetAllMock.mockResolvedValueOnce([
      makeSnapshotLocationBinding({
        datasetId,
        workspaceId: OTHER_WORKSPACE_ID,
      }),
    ]);

    await preparePublishSnapshot({
      access: capturePublishAccess()(OTHER_WORKSPACE_ID),
      dashboard: makeDashboardForQueries({
        queries: [`SELECT * FROM "${datasetId}"`],
        workspaceId: OTHER_WORKSPACE_ID,
      }),
      settings: { version: 1, slices: {} },
      maps: [],
    });
    expect(geocodingBindingGetAllMock).toHaveBeenCalledWith({
      where: {
        dataset_id: { in: [datasetId] },
        workspace_id: { eq: OTHER_WORKSPACE_ID },
      },
    });

    geocodingBindingGetAllMock.mockClear();
    const emptyPrepared = await preparePublishSnapshot({
      access: capturePublishAccess()(OTHER_WORKSPACE_ID),
      dashboard: makeDashboardForQueries({
        queries: [],
        workspaceId: OTHER_WORKSPACE_ID,
      }),
      settings: { version: 1, slices: {} },
      maps: [],
    });
    expect(emptyPrepared.datasetIds).toEqual([]);
    expect(geocodingBindingGetAllMock).not.toHaveBeenCalled();
  });

  it("prevents a blind Parquet copy when location settings cannot be read", async () => {
    const datasetId = DATASET_IDS[0];
    seedSingleLocatedDataset({ datasetId });
    geocodingBindingGetAllMock.mockRejectedValueOnce(
      new Error("location settings read failed"),
    );

    await expect(publishAllColumnsDataset(datasetId)).rejects.toThrow(
      "location settings read failed",
    );
    expect(downloadDatasetMock).not.toHaveBeenCalled();
    expect(openDatasetDownloadMock).not.toHaveBeenCalled();
    expect(localDatasetGetByIdMock).not.toHaveBeenCalled();
    expect(runQueryMock).not.toHaveBeenCalled();
    expect(uploadDatasetMock).not.toHaveBeenCalled();
  });

  it("retains display location columns in narrowed queried and custom slices", async () => {
    const datasetId = DATASET_IDS[0];
    seedSingleLocatedDataset({ datasetId });
    const sliceFrom = `FROM (SELECT * FROM "${datasetId}") AS _ava_slice`;

    await prepareAndUploadSnapshots({
      dashboard: makeDashboardForQueries({
        queries: [`SELECT street, latitude FROM "${datasetId}"`],
      }),
      slices: { [datasetId]: { mode: "queried" } },
    });
    expect(downloadDatasetMock).not.toHaveBeenCalled();
    expect(runQueryMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        returnType: "parquet",
        rawSql: `SELECT _ava_slice."street", _ava_slice."latitude" ${sliceFrom}`,
      }),
    );

    await prepareAndUploadSnapshots({
      dashboard: makeDashboardForQueries({
        queries: [`SELECT street FROM "${datasetId}"`],
      }),
      slices: {
        [datasetId]: {
          mode: "custom",
          columns: ["street", "latitude", "location_match"],
          rowFilters: [],
        },
      },
    });
    expect(downloadDatasetMock).not.toHaveBeenCalled();
    expect(runQueryMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        returnType: "parquet",
        rawSql: `SELECT _ava_slice."street", _ava_slice."latitude", _ava_slice."location_match" ${sliceFrom}`,
      }),
    );
  });

  it("resolves required location output names strictly by column ID including renamed outputs and passes them to slice SQL", async () => {
    const datasetId = DATASET_IDS[0];
    const renamedOutputs = ["Lat (deg)", "Lng (deg)", "Match Quality"] as const;
    datasetGetAllMock.mockResolvedValue([
      makeSnapshotDataset({ datasetId, sourceType: "csv_file" }),
    ]);
    datasetColumnGetAllMock.mockResolvedValue([
      ...makeLocatedDatasetColumns({
        datasetId,
        outputNames: {
          latitude: renamedOutputs[0],
          longitude: renamedOutputs[1],
          locationMatch: renamedOutputs[2],
        },
      }),
      makeSnapshotColumn({
        columnIdx: 4,
        datasetId,
        id: "70000000-0000-4000-8000-000000000020",
        name: "latitude",
      }),
    ]);
    geocodingBindingGetAllMock.mockResolvedValue([
      makeSnapshotLocationBinding({ datasetId }),
    ]);

    const prepared = await publishAllColumnsDataset(datasetId);

    expect(prepared.requiredLocationOutputsByDatasetId).toEqual({
      [datasetId]: [...renamedOutputs],
    });
    expect(runQueryMock).toHaveBeenCalledWith(
      expect.objectContaining({
        rawSql: _expectedEnforcedStarSql({
          datasetId,
          outputs: renamedOutputs,
        }),
      }),
    );
  });

  it("fails preparation with zero queries and zero uploads when a located dataset is missing a bound output column ID or has non-distinct IDs", async () => {
    const datasetId = DATASET_IDS[0];
    datasetGetAllMock.mockResolvedValue([
      makeSnapshotDataset({ datasetId, sourceType: "csv_file" }),
    ]);
    datasetColumnGetAllMock.mockResolvedValue(
      makeLocatedDatasetColumns({ datasetId }),
    );
    geocodingBindingGetAllMock.mockResolvedValueOnce([
      makeSnapshotLocationBinding({
        datasetId,
        longitudeColumnId: MISSING_COLUMN_ID,
      }),
    ]);
    await expect(publishAllColumnsDataset(datasetId)).rejects.toThrow(
      "location",
    );

    geocodingBindingGetAllMock.mockResolvedValueOnce([
      makeSnapshotLocationBinding({
        datasetId,
        longitudeColumnId: LOCATED_LATITUDE_COLUMN_ID,
      }),
    ]);
    await expect(publishAllColumnsDataset(datasetId)).rejects.toThrow(
      "location",
    );

    expect(runQueryMock).not.toHaveBeenCalled();
    expect(downloadDatasetMock).not.toHaveBeenCalled();
    expect(uploadDatasetMock).not.toHaveBeenCalled();
  });

  it("aborts with zero uploads when the workspace snapshot query rejects due to missing location outputs", async () => {
    const datasetId = DATASET_IDS[0];
    seedSingleLocatedDataset({ datasetId });
    runQueryMock.mockRejectedValueOnce(
      new Error('Binder Error: Referenced column "latitude" not found'),
    );

    await expect(publishAllColumnsDataset(datasetId)).rejects.toThrow(
      'Referenced column "latitude" not found',
    );
    expect(uploadDatasetMock).not.toHaveBeenCalled();
  });
});
