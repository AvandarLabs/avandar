import { DatasetGeocodingBindingParsers } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBindingParsers";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";

/** The ids every location settings fixture uses. */
export const GEOCODING_BINDING_FIXTURE_IDS = {
  /** The workspace that owns the dataset. */
  workspaceId: "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d",
  /** The dataset the settings are for. */
  datasetId: "7d1e2a3b-4c5d-4e6f-8a9b-0c1d2e3f4a5b",
  /** The most specific address column. */
  streetColumnId: "2b3c4d5e-6f70-4a81-9b2c-3d4e5f6a7b8c",
  /** The less specific address column. */
  districtColumnId: "3c4d5e6f-7081-4b92-8c3d-4e5f6a7b8c9d",
  /** The column found latitudes are shown in. */
  latitudeColumnId: "5c6d7e8f-9001-4b2c-8d3e-4f5a6b7c8d9e",
  /** The column found longitudes are shown in. */
  longitudeColumnId: "6d7e8f90-0112-4c3d-9e4f-5a6b7c8d9e0f",
  /** The column each match quality is shown in. */
  matchColumnId: "7e8f9001-1223-4d4e-8f5a-6b7c8d9e0f1a",
  /** The user who agreed to find locations. */
  consentedBy: "9f8e7d6c-5b4a-4c3d-9e2f-1a0b9c8d7e6f",
} as const;

/**
 * Creates a dataset's location settings for tests of what reads them, such as
 * a hook over a dataset that reads a street column and a district column for
 * Peru, in Spanish. Takes database fields, and fills in the ones not given.
 */
export function createGeocodingBindingFixture(
  overrides?: Readonly<Partial<DatasetGeocodingBinding.T<"DBRead">>>,
): DatasetGeocodingBinding.T {
  const ids = GEOCODING_BINDING_FIXTURE_IDS;
  return DatasetGeocodingBindingParsers.fromDBReadToModelRead({
    id: "4b5c6d7e-8f90-4a1b-9c2d-3e4f5a6b7c8d",
    workspace_id: ids.workspaceId,
    dataset_id: ids.datasetId,
    address_column_ids: [ids.streetColumnId, ids.districtColumnId],
    country_code: "pe",
    language: "es",
    latitude_column_id: ids.latitudeColumnId,
    longitude_column_id: ids.longitudeColumnId,
    match_column_id: ids.matchColumnId,
    consented_by: ids.consentedBy,
    consented_at: "2026-12-20T12:00:00+00:00",
    created_at: "2026-12-20T12:00:00+00:00",
    updated_at: "2026-12-20T12:00:00+00:00",
    ...overrides,
  });
}
