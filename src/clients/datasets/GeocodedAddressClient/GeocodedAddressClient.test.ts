import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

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

const MANUAL_ROW = {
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
  it("reads the dataset's found locations through the mirrored getAll", async () => {
    const getAllSpy = vi
      .spyOn(GeocodedAddressClient, "getAll")
      .mockResolvedValue([]);
    await GeocodedAddressClient.getAllByDatasetId({ datasetId: DATASET_ID });
    expect(getAllSpy).toHaveBeenCalledWith({
      where: { dataset_id: { eq: DATASET_ID } },
    });
  });
});
