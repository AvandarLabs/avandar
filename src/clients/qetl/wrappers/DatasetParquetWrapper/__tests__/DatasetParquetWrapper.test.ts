/** Tests file-backed Parquet dataset acquisition and schema description. */

import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  CONCEPT_REF,
  CONTEXT,
  csvSourceGetAllMock,
  DATASET_ID,
  DATASET_REF,
  datasetColumnGetAllMock,
  downloadDatasetMock,
  getImportJobMock,
  localDatasetGetByIdMock,
  mockDataset,
  resetDatasetParquetWrapperMocks,
  waitForImportMock,
  WORKSPACE_ID,
  xlsxSourceGetAllMock,
} from "@/clients/qetl/wrappers/DatasetParquetWrapper/__tests__/DatasetParquetWrapper.fixtures";
import { createDatasetParquetWrapper } from "@/clients/qetl/wrappers/DatasetParquetWrapper/DatasetParquetWrapper";

beforeEach(() => {
  resetDatasetParquetWrapperMocks();
});

describe("DatasetParquetWrapper", () => {
  it("handles dataset refs and leaves concept refs to another wrapper", () => {
    const wrapper = createDatasetParquetWrapper();

    expect(wrapper.handles(DATASET_REF)).toBe(true);
    expect(wrapper.handles(CONCEPT_REF)).toBe(false);
  });

  it("downloads a csv dataset's stored parquet from its own workspace", async () => {
    mockDataset("csv_file");
    const parquetBlob = new Blob(["csv-parquet"]);
    downloadDatasetMock.mockResolvedValue(parquetBlob);
    const wrapper = createDatasetParquetWrapper();

    const acquired = await wrapper.acquire!(
      { ref: DATASET_REF, columns: "all" },
      CONTEXT,
    );

    expect(csvSourceGetAllMock).toHaveBeenCalledTimes(1);
    expect(xlsxSourceGetAllMock).not.toHaveBeenCalled();
    expect(downloadDatasetMock).toHaveBeenCalledWith({
      datasetId: DATASET_ID,
      workspaceId: WORKSPACE_ID,
      throwIfNotFound: true,
    });
    expect(acquired).toEqual({
      ref: DATASET_REF,
      parquetBlob,
      sourceVersion: undefined,
    });
  });

  it("reads an xlsx dataset through the xlsx source client", async () => {
    mockDataset("xlsx_file");
    downloadDatasetMock.mockResolvedValue(new Blob(["xlsx-parquet"]));
    const wrapper = createDatasetParquetWrapper();

    await wrapper.acquire!({ ref: DATASET_REF, columns: "all" }, CONTEXT);

    expect(xlsxSourceGetAllMock).toHaveBeenCalledTimes(1);
    expect(csvSourceGetAllMock).not.toHaveBeenCalled();
  });

  it("reports the dataset it failed to download when storage has no parquet", async () => {
    mockDataset("csv_file");
    downloadDatasetMock.mockRejectedValue(new Error("Object not found"));
    const wrapper = createDatasetParquetWrapper();

    await expect(
      wrapper.acquire!({ ref: DATASET_REF, columns: "all" }, CONTEXT),
    ).rejects.toThrow(
      `Failed to download data for csv_file dataset '${DATASET_ID}' (cases)`,
    );
  });

  it("reads a file kept offline from this device's copy, not storage", async () => {
    mockDataset("csv_file");
    csvSourceGetAllMock.mockResolvedValue([
      { datasetId: DATASET_ID, isInCloudStorage: false },
    ]);
    const localParquet = new Blob(["local-parquet"]);
    localDatasetGetByIdMock.mockResolvedValue({
      datasetId: DATASET_ID,
      parseStatus: "ready",
      parquetData: localParquet,
    });
    const wrapper = createDatasetParquetWrapper();

    const acquired = await wrapper.acquire!(
      { ref: DATASET_REF, columns: "all" },
      CONTEXT,
    );

    expect(localDatasetGetByIdMock).toHaveBeenCalledWith({ id: DATASET_ID });
    expect(downloadDatasetMock).not.toHaveBeenCalled();
    expect(acquired.parquetBlob).toBe(localParquet);
  });

  it("waits for a resumed transcode before reading a file kept offline", async () => {
    mockDataset("xlsx_file");
    xlsxSourceGetAllMock.mockResolvedValue([
      { datasetId: DATASET_ID, isInCloudStorage: false },
    ]);
    const localParquet = new Blob(["local-parquet"]);
    getImportJobMock.mockReturnValue({ status: "running" });
    waitForImportMock.mockImplementation(async () => {
      localDatasetGetByIdMock.mockResolvedValue({
        datasetId: DATASET_ID,
        parseStatus: "ready",
        parquetData: localParquet,
      });
    });
    const wrapper = createDatasetParquetWrapper();

    const acquired = await wrapper.acquire!(
      { ref: DATASET_REF, columns: "all" },
      CONTEXT,
    );

    expect(waitForImportMock).toHaveBeenCalledWith(DATASET_ID);
    expect(acquired.parquetBlob).toBe(localParquet);
  });

  it("reads this device's copy when storage has none", async () => {
    mockDataset("csv_file");
    downloadDatasetMock.mockRejectedValue(new Error("Object not found"));
    const localParquet = new Blob(["local-parquet"]);
    localDatasetGetByIdMock.mockResolvedValue({
      datasetId: DATASET_ID,
      parseStatus: "ready",
      parquetData: localParquet,
    });
    const wrapper = createDatasetParquetWrapper();

    const acquired = await wrapper.acquire!(
      { ref: DATASET_REF, columns: "all" },
      CONTEXT,
    );

    expect(downloadDatasetMock).toHaveBeenCalledTimes(1);
    expect(acquired.parquetBlob).toBe(localParquet);
  });

  it("reads this device's copy when the download fails", async () => {
    mockDataset("pdf_file");
    downloadDatasetMock.mockRejectedValue(new Error("Failed to fetch"));
    const localParquet = new Blob(["local-parquet"]);
    localDatasetGetByIdMock.mockResolvedValue({
      datasetId: DATASET_ID,
      parseStatus: "ready",
      parquetData: localParquet,
    });
    const wrapper = createDatasetParquetWrapper();

    const acquired = await wrapper.acquire!(
      { ref: DATASET_REF, columns: "all" },
      CONTEXT,
    );

    expect(acquired.parquetBlob).toBe(localParquet);
  });

  it("reports a file kept offline that this device has no copy of", async () => {
    mockDataset("csv_file");
    csvSourceGetAllMock.mockResolvedValue([
      { datasetId: DATASET_ID, isInCloudStorage: false },
    ]);
    localDatasetGetByIdMock.mockResolvedValue(undefined);
    const wrapper = createDatasetParquetWrapper();

    await expect(
      wrapper.acquire!({ ref: DATASET_REF, columns: "all" }, CONTEXT),
    ).rejects.toThrow(
      `The csv_file dataset '${DATASET_ID}' (cases) is kept offline, and this device has no copy of its rows`,
    );
    expect(downloadDatasetMock).not.toHaveBeenCalled();
  });

  it("refuses a dataset whose source type belongs to another wrapper", async () => {
    mockDataset("google_sheets");
    const wrapper = createDatasetParquetWrapper();

    await expect(
      wrapper.acquire!({ ref: DATASET_REF, columns: "all" }, CONTEXT),
    ).rejects.toThrow(/google_sheets dataset, which the dataset Parquet/);
  });

  it("fetches every column even when a subset is requested", async () => {
    const fetchParquet = vi.fn().mockResolvedValue(new Blob(["parquet"]));
    const wrapper = createDatasetParquetWrapper({ fetchParquet });

    await wrapper.acquire!({ ref: DATASET_REF, columns: ["a"] }, CONTEXT);

    expect(fetchParquet).toHaveBeenCalledWith(DATASET_REF);
  });

  it("describes a dataset with its stored columns as duckdb types", async () => {
    datasetColumnGetAllMock.mockResolvedValue([
      { name: "district", dataType: "varchar" },
      { name: "cases", dataType: "bigint" },
    ]);
    const wrapper = createDatasetParquetWrapper();

    await expect(wrapper.describe(DATASET_REF, CONTEXT)).resolves.toEqual({
      columns: [
        { name: "district", dataType: "VARCHAR", isArray: false },
        { name: "cases", dataType: "BIGINT", isArray: false },
      ],
    });
  });
});
