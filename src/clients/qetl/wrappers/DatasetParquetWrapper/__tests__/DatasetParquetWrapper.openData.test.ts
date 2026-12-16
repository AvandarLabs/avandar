/** Tests open-data catalog and API-backed Parquet acquisition. */

import { MIMEType } from "@avandar/utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  CATALOG_ENTRY_ID,
  catalogEntryGetOneMock,
  CONTEXT,
  DATASET_REF,
  downloadDatasetMock,
  mockDataset,
  resetDatasetParquetWrapperMocks,
} from "@/clients/qetl/wrappers/DatasetParquetWrapper/__tests__/DatasetParquetWrapper.fixtures";
import { createDatasetParquetWrapper } from "@/clients/qetl/wrappers/DatasetParquetWrapper/DatasetParquetWrapper";

beforeEach(() => {
  resetDatasetParquetWrapperMocks();
});

describe("DatasetParquetWrapper open data", () => {
  it("downloads open data from the parquet url its catalog listing names", async () => {
    mockDataset("open_data");
    catalogEntryGetOneMock.mockResolvedValue({
      id: CATALOG_ENTRY_ID,
      canonicalUrls: [
        "https://data.example/cases.csv",
        "https://data.example/cases.PARQUET",
      ],
    });
    const parquetBlob = new Blob(["open-data-parquet"]);
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      blob: async () => {
        return parquetBlob;
      },
    });
    vi.stubGlobal("fetch", fetchMock);
    const wrapper = createDatasetParquetWrapper();

    const acquired = await wrapper.acquire!(
      { ref: DATASET_REF, columns: "all" },
      CONTEXT,
    );

    expect(fetchMock).toHaveBeenCalledWith(
      "https://data.example/cases.PARQUET",
    );
    expect(downloadDatasetMock).not.toHaveBeenCalled();
    expect(acquired.parquetBlob).toBe(parquetBlob);
  });

  it("refuses open data whose catalog listing has no parquet url", async () => {
    mockDataset("open_data");
    catalogEntryGetOneMock.mockResolvedValue({
      id: CATALOG_ENTRY_ID,
      canonicalUrls: ["https://data.example/cases.csv"],
    });
    const wrapper = createDatasetParquetWrapper();

    await expect(
      wrapper.acquire!({ ref: DATASET_REF, columns: "all" }, CONTEXT),
    ).rejects.toThrow("No Parquet URL in catalog for dataset 'cases'");
  });

  it("reads an API-backed listing from its one-part Parquet copy", async () => {
    mockDataset("open_data");
    catalogEntryGetOneMock.mockResolvedValue({
      id: CATALOG_ENTRY_ID,
      accessKind: "api_resource",
    });
    const partBlob = new Blob(["part"], { type: MIMEType.APPLICATION_PARQUET });
    const mergeParquetParts = vi.fn();
    const wrapper = createDatasetParquetWrapper({
      fetchApiOpenDataParquetCopy: async () => {
        return {
          partBlobs: [partBlob],
          sourceVersion: "socrata:1",
          isStale: false,
        };
      },
      mergeParquetParts,
    });

    const acquired = await wrapper.acquire!(
      { ref: DATASET_REF, columns: "all" },
      CONTEXT,
    );

    expect(acquired.parquetBlob).toBe(partBlob);
    expect(acquired.sourceVersion).toBe("socrata:1");
    expect(mergeParquetParts).not.toHaveBeenCalled();
  });

  it("serves a current copy for 15 minutes, so a changed source is noticed", async () => {
    mockDataset("open_data");
    catalogEntryGetOneMock.mockResolvedValue({
      id: CATALOG_ENTRY_ID,
      accessKind: "api_resource",
    });
    const wrapper = createDatasetParquetWrapper({
      fetchApiOpenDataParquetCopy: async () => {
        return {
          partBlobs: [new Blob(["part"])],
          sourceVersion: "socrata:1",
          isStale: false,
        };
      },
    });

    const acquired = await wrapper.acquire!(
      { ref: DATASET_REF, columns: "all" },
      CONTEXT,
    );

    expect(acquired.maxAgeMs).toBe(15 * 60_000);
  });

  it("merges a copy's parts, in row order, into one Parquet blob", async () => {
    mockDataset("open_data");
    catalogEntryGetOneMock.mockResolvedValue({
      id: CATALOG_ENTRY_ID,
      accessKind: "api_resource",
    });
    const partBlobs = [new Blob(["part-0"]), new Blob(["part-1"])];
    const mergedBlob = new Blob(["merged"]);
    const mergeParquetParts = vi.fn().mockResolvedValue(mergedBlob);
    const wrapper = createDatasetParquetWrapper({
      fetchApiOpenDataParquetCopy: async () => {
        return { partBlobs, sourceVersion: undefined, isStale: false };
      },
      mergeParquetParts,
    });

    const acquired = await wrapper.acquire!(
      { ref: DATASET_REF, columns: "all" },
      CONTEXT,
    );

    expect(mergeParquetParts).toHaveBeenCalledWith(partBlobs);
    expect(acquired.parquetBlob).toBe(mergedBlob);
  });

  it("serves a stale copy only briefly, so the rebuilt copy is read soon", async () => {
    mockDataset("open_data");
    catalogEntryGetOneMock.mockResolvedValue({
      id: CATALOG_ENTRY_ID,
      accessKind: "api_resource",
    });
    const wrapper = createDatasetParquetWrapper({
      fetchApiOpenDataParquetCopy: async () => {
        return {
          partBlobs: [new Blob(["part"])],
          sourceVersion: "socrata:1",
          isStale: true,
        };
      },
    });

    const acquired = await wrapper.acquire!(
      { ref: DATASET_REF, columns: "all" },
      CONTEXT,
    );

    expect(acquired.maxAgeMs).toBe(5 * 60_000);
  });

  it("fails the load when the listing's copy cannot be read", async () => {
    mockDataset("open_data");
    catalogEntryGetOneMock.mockResolvedValue({
      id: CATALOG_ENTRY_ID,
      accessKind: "api_resource",
    });
    const copyError = new Error("no pipeline server is configured");
    const wrapper = createDatasetParquetWrapper({
      fetchApiOpenDataParquetCopy: async () => {
        throw copyError;
      },
    });

    await expect(
      wrapper.acquire!({ ref: DATASET_REF, columns: "all" }, CONTEXT),
    ).rejects.toBe(copyError);
  });
});
