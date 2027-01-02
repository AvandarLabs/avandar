import { beforeEach, describe, expect, it, vi } from "vitest";
import { DatasetGeocodingBindingParsers } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";

const { rpcMock } = vi.hoisted(() => {
  return { rpcMock: vi.fn() };
});

vi.mock("$/db/supabase/AvaSupabase", () => {
  return {
    AvaSupabase: {
      db: () => {
        return {
          from: vi.fn(),
          schema: () => {
            return { rpc: rpcMock };
          },
        };
      },
    },
  };
});

const { DatasetGeocodingBindingClient } =
  await import("./DatasetGeocodingBindingClient");

const DATASET_ID = "c2400001-0000-4000-8000-000000000001" as Dataset.Id;
const STREET_COLUMN_ID =
  "c2500001-0000-4000-8000-000000000001" as DatasetColumn.Id;
const CITY_COLUMN_ID =
  "c2500002-0000-4000-8000-000000000002" as DatasetColumn.Id;

const SAVED_ROW: DatasetGeocodingBinding.T<"DBRead"> = {
  address_column_ids: [STREET_COLUMN_ID, CITY_COLUMN_ID],
  consented_at: "2026-12-20T10:00:00+00:00",
  consented_by: "c2000001-0000-4000-8000-000000000001",
  country_code: "gb",
  created_at: "2026-12-20T10:00:00+00:00",
  dataset_id: DATASET_ID,
  id: "c2600001-0000-4000-8000-000000000001",
  language: "en",
  latitude_column_id: "c2500003-0000-4000-8000-000000000003",
  longitude_column_id: "c2500004-0000-4000-8000-000000000004",
  match_column_id: "c2500005-0000-4000-8000-000000000005",
  updated_at: "2026-12-20T10:00:00+00:00",
  workspace_id: "c2100001-0000-4000-8000-000000000001",
};

beforeEach(() => {
  rpcMock.mockReset();
  vi.restoreAllMocks();
});

describe("DatasetGeocodingBindingClient.save", () => {
  it("saves the address columns most specific first, with the country and language", async () => {
    rpcMock.mockReturnValue({
      throwOnError: () => {
        return Promise.resolve({ data: SAVED_ROW });
      },
    });
    await DatasetGeocodingBindingClient.save({
      datasetId: DATASET_ID,
      addressColumnIds: [STREET_COLUMN_ID, CITY_COLUMN_ID],
      countryCode: "gb",
      language: "en",
    });
    expect(rpcMock).toHaveBeenCalledWith(
      "rpc_datasets__save_geocoding_binding",
      {
        p_dataset_id: DATASET_ID,
        p_address_column_ids: [STREET_COLUMN_ID, CITY_COLUMN_ID],
        p_country_code: "gb",
        p_language: "en",
      },
    );
  });

  it("returns the saved settings as a model", async () => {
    rpcMock.mockReturnValue({
      throwOnError: () => {
        return Promise.resolve({ data: SAVED_ROW });
      },
    });
    const binding = await DatasetGeocodingBindingClient.save({
      datasetId: DATASET_ID,
      addressColumnIds: [STREET_COLUMN_ID, CITY_COLUMN_ID],
      countryCode: "gb",
      language: "en",
    });
    expect(binding.matchColumnId).toBe("c2500005-0000-4000-8000-000000000005");
  });
});

describe("DatasetGeocodingBindingClient.getByDatasetId", () => {
  it("returns undefined when the dataset has no location settings", async () => {
    vi.spyOn(DatasetGeocodingBindingClient, "getOne").mockResolvedValue(
      undefined,
    );
    await expect(
      DatasetGeocodingBindingClient.getByDatasetId({
        datasetId: DATASET_ID,
      }),
    ).resolves.toBeUndefined();
  });

  it("returns the dataset's location settings model when a row exists", async () => {
    const binding =
      DatasetGeocodingBindingParsers.fromDBReadToModelRead(SAVED_ROW);
    vi.spyOn(DatasetGeocodingBindingClient, "getOne").mockResolvedValue(
      binding,
    );
    await expect(
      DatasetGeocodingBindingClient.getByDatasetId({
        datasetId: DATASET_ID,
      }),
    ).resolves.toEqual(binding);
  });
});
