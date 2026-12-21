import { beforeEach, describe, expect, it, vi } from "vitest";
import { GeocodedAddressParsers } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";

const { rpcMock } = vi.hoisted(() => {
  return { rpcMock: vi.fn() };
});

vi.mock("$/db/supabase/AvaSupabase", () => {
  return {
    AvaSupabase: {
      db: () => {
        return { from: vi.fn(), rpc: rpcMock };
      },
    },
  };
});

const { GeocodedAddressClient } = await import("./GeocodedAddressClient");

const DATASET_ID = "c2400001-0000-4000-8000-000000000001" as Dataset.Id;

const MANUAL_ROW: GeocodedAddress.T<"DBRead"> = {
  address_key: "baker street museum, london",
  address_text: "Baker Street Museum, London",
  confidence: null,
  created_at: "2026-12-20T10:00:00+00:00",
  dataset_id: DATASET_ID,
  id: "c2700003-0000-4000-8000-000000000003",
  latitude: 51.5237,
  longitude: -0.1585,
  matched_label: null,
  matched_level: null,
  precision: null,
  source: "manual",
  status: "found",
  updated_at: "2026-12-20T10:00:00+00:00",
  workspace_id: "c2100001-0000-4000-8000-000000000001",
};

function _makeFoundLocation(id: string): GeocodedAddress.T {
  return GeocodedAddressParsers.fromDBReadToModelRead({
    ...MANUAL_ROW,
    id,
    address_key: `address ${id}`,
    address_text: `Address ${id}`,
  });
}

const ROW_0 = _makeFoundLocation("c2700001-0000-4000-8000-000000000001");
const ROW_1 = _makeFoundLocation("c2700002-0000-4000-8000-000000000002");
const ROW_2 = _makeFoundLocation("c2700003-0000-4000-8000-000000000003");

function _mockRpcData(data: unknown): void {
  rpcMock.mockReturnValue({
    throwOnError: () => {
      return Promise.resolve({ data });
    },
  });
}

beforeEach(() => {
  rpcMock.mockReset();
  vi.restoreAllMocks();
});

describe("GeocodedAddressClient.setManualLocation", () => {
  it("sends an empty label when none was chosen", async () => {
    _mockRpcData(MANUAL_ROW);
    await GeocodedAddressClient.setManualLocation({
      datasetId: DATASET_ID,
      addressKey: "baker street museum, london",
      addressText: "Baker Street Museum, London",
      latitude: 51.5237,
      longitude: -0.1585,
      matchedLabel: undefined,
    });
    expect(rpcMock).toHaveBeenCalledWith("rpc_datasets__set_manual_location", {
      p_dataset_id: DATASET_ID,
      p_address_key: "baker street museum, london",
      p_address_text: "Baker Street Museum, London",
      p_latitude: 51.5237,
      p_longitude: -0.1585,
      p_matched_label: "",
    });
  });

  it("returns the hand-placed location as a model", async () => {
    _mockRpcData(MANUAL_ROW);
    const address = await GeocodedAddressClient.setManualLocation({
      datasetId: DATASET_ID,
      addressKey: "baker street museum, london",
      addressText: "Baker Street Museum, London",
      latitude: 51.5237,
      longitude: -0.1585,
      matchedLabel: "Baker Street Museum",
    });
    expect(rpcMock).toHaveBeenCalledWith("rpc_datasets__set_manual_location", {
      p_dataset_id: DATASET_ID,
      p_address_key: "baker street museum, london",
      p_address_text: "Baker Street Museum, London",
      p_latitude: 51.5237,
      p_longitude: -0.1585,
      p_matched_label: "Baker Street Museum",
    });
    expect([address.source, address.precision]).toEqual(["manual", undefined]);
  });
});

describe("GeocodedAddressClient.clearManualLocation", () => {
  it("clears one address key of one dataset", async () => {
    _mockRpcData(null);
    await GeocodedAddressClient.clearManualLocation({
      datasetId: DATASET_ID,
      addressKey: "baker street museum, london",
    });
    expect(rpcMock).toHaveBeenCalledWith(
      "rpc_datasets__clear_manual_location",
      {
        p_dataset_id: DATASET_ID,
        p_address_key: "baker street museum, london",
      },
    );
  });
});

describe("GeocodedAddressClient.getAllByDatasetId", () => {
  it("reads a single page ordered by ID ascending", async () => {
    const getPageSpy = vi
      .spyOn(GeocodedAddressClient, "getPage")
      .mockResolvedValueOnce({
        rows: [ROW_0, ROW_1],
        totalRows: 2,
        totalPages: 1,
        nextPage: undefined,
        prevPage: undefined,
      });
    const rows = await GeocodedAddressClient.getAllByDatasetId({
      datasetId: DATASET_ID,
    });
    expect(getPageSpy).toHaveBeenCalledTimes(1);
    expect(getPageSpy).toHaveBeenCalledWith({
      where: { dataset_id: { eq: DATASET_ID } },
      orderBy: [{ column: "id", direction: "asc" }],
      pageSize: 500,
      pageNum: 0,
    });
    expect(rows).toEqual([ROW_0, ROW_1]);
  });

  it("deduplicates overlapping boundary rows across ordered pages", async () => {
    const getPageSpy = vi
      .spyOn(GeocodedAddressClient, "getPage")
      .mockResolvedValueOnce({
        rows: [ROW_0, ROW_1, ROW_2],
        totalRows: 3,
        totalPages: 2,
        nextPage: 1,
        prevPage: undefined,
      })
      .mockResolvedValueOnce({
        rows: [ROW_2],
        totalRows: 3,
        totalPages: 2,
        nextPage: undefined,
        prevPage: 0,
      });
    const rows = await GeocodedAddressClient.getAllByDatasetId({
      datasetId: DATASET_ID,
    });
    expect(getPageSpy).toHaveBeenCalledTimes(2);
    expect(getPageSpy).toHaveBeenNthCalledWith(1, {
      where: { dataset_id: { eq: DATASET_ID } },
      orderBy: [{ column: "id", direction: "asc" }],
      pageSize: 500,
      pageNum: 0,
    });
    expect(getPageSpy).toHaveBeenNthCalledWith(2, {
      where: { dataset_id: { eq: DATASET_ID } },
      orderBy: [{ column: "id", direction: "asc" }],
      pageSize: 500,
      pageNum: 1,
    });
    expect(rows).toEqual([ROW_0, ROW_1, ROW_2]);
  });

  it("stops paginating when nextPage reaches or exceeds totalPages", async () => {
    const getPageSpy = vi
      .spyOn(GeocodedAddressClient, "getPage")
      .mockResolvedValueOnce({
        rows: [ROW_0, ROW_1],
        totalRows: 3,
        totalPages: 2,
        nextPage: 1,
        prevPage: undefined,
      })
      .mockResolvedValueOnce({
        rows: [ROW_2],
        totalRows: 1,
        totalPages: 1,
        nextPage: 2,
        prevPage: 0,
      })
      .mockRejectedValue(new Error("Unexpected page fetch past totalPages"));
    const rows = await GeocodedAddressClient.getAllByDatasetId({
      datasetId: DATASET_ID,
    });
    expect(getPageSpy).toHaveBeenCalledTimes(2);
    expect(rows).toEqual([ROW_0, ROW_1, ROW_2]);
  });

  it("stops paginating when a page returns no rows", async () => {
    const getPageSpy = vi
      .spyOn(GeocodedAddressClient, "getPage")
      .mockResolvedValueOnce({
        rows: [ROW_0, ROW_1],
        totalRows: 4,
        totalPages: 3,
        nextPage: 1,
        prevPage: undefined,
      })
      .mockResolvedValueOnce({
        rows: [],
        totalRows: 4,
        totalPages: 3,
        nextPage: 2,
        prevPage: 0,
      })
      .mockRejectedValue(new Error("Unexpected page fetch after empty page"));
    const rows = await GeocodedAddressClient.getAllByDatasetId({
      datasetId: DATASET_ID,
    });
    expect(getPageSpy).toHaveBeenCalledTimes(2);
    expect(rows).toEqual([ROW_0, ROW_1]);
  });
});
