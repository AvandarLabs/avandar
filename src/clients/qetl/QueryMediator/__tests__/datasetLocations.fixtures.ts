/**
 * Shared test factories for dataset columns, location settings, and found
 * locations under consistent workspace and dataset UUIDs.
 */

import { Model } from "@avandar/models";
import { makePrincipalKeyFromWorkspaceSession } from "$/models/relations/RelationCacheKey/RelationCacheKey";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { PrincipalKey } from "$/models/relations/RelationCacheKey/RelationCacheKey.types";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";

/** Canonical workspace UUID shared by dataset location test fixtures. */
export const LOCATED_WORKSPACE_ID =
  "11111111-1111-4111-8111-111111111111" as Workspace.Id;

/** Canonical user UUID shared by dataset location test fixtures. */
export const LOCATED_USER_ID =
  "00000000-0000-4000-8000-000000000001" as User.Id;

/** Canonical dataset UUID shared by dataset location test fixtures. */
export const LOCATED_DATASET_ID =
  "22222222-2222-4222-8222-222222222222" as Dataset.Id;

/** Workspace session principal key matching the shared workspace and user. */
export const LOCATED_PRINCIPAL_KEY: PrincipalKey =
  makePrincipalKeyFromWorkspaceSession({
    workspaceId: LOCATED_WORKSPACE_ID,
    userId: LOCATED_USER_ID,
  });

/** Default `street` address column UUID for located dataset fixtures. */
export const LOCATED_STREET_COLUMN_ID =
  "33333333-3333-4333-8333-333333333301" as DatasetColumn.Id;

/** Default `city` address column UUID for located dataset fixtures. */
export const LOCATED_CITY_COLUMN_ID =
  "33333333-3333-4333-8333-333333333302" as DatasetColumn.Id;

/** Default `latitude` location column UUID for located dataset fixtures. */
export const LOCATED_LATITUDE_COLUMN_ID =
  "33333333-3333-4333-8333-333333333303" as DatasetColumn.Id;

/** Default `longitude` location column UUID for located dataset fixtures. */
export const LOCATED_LONGITUDE_COLUMN_ID =
  "33333333-3333-4333-8333-333333333304" as DatasetColumn.Id;

/** Default `location_match` column UUID for located dataset fixtures. */
export const LOCATED_MATCH_COLUMN_ID =
  "33333333-3333-4333-8333-333333333305" as DatasetColumn.Id;

/** Default location settings UUID for located dataset fixtures. */
export const LOCATION_SETTINGS_ID =
  "44444444-4444-4444-8444-444444444401" as DatasetGeocodingBinding.Id;

/** Default found location UUID for located dataset fixtures. */
export const FOUND_LOCATION_ID =
  "55555555-5555-4555-8555-555555555501" as GeocodedAddress.Id;

const FIXTURE_TIMESTAMP = "2026-12-20T10:00:00.000Z";

/** Per-column and scope overrides accepted by `makeLocatedColumnsForTest`. */
export type LocatedColumnsOverrides = {
  datasetId?: Dataset.Id;
  workspaceId?: Workspace.Id;
  street?: Readonly<Partial<DatasetColumn.T>>;
  city?: Readonly<Partial<DatasetColumn.T>>;
  latitude?: Readonly<Partial<DatasetColumn.T>>;
  longitude?: Readonly<Partial<DatasetColumn.T>>;
  match?: Readonly<Partial<DatasetColumn.T>>;
};

type LocatedColumnKey = "street" | "city" | "latitude" | "longitude" | "match";

const DEFAULT_LOCATED_COLUMN_SPECS: ReadonlyArray<{
  key: LocatedColumnKey;
  defaults: Readonly<Partial<DatasetColumn.T>>;
}> = [
  {
    key: "street",
    defaults: {
      id: LOCATED_STREET_COLUMN_ID,
      originalName: "street",
      name: "street",
      columnIdx: 0,
    },
  },
  {
    key: "city",
    defaults: {
      id: LOCATED_CITY_COLUMN_ID,
      originalName: "city",
      name: "city",
      columnIdx: 1,
    },
  },
  {
    key: "latitude",
    defaults: {
      id: LOCATED_LATITUDE_COLUMN_ID,
      originalName: "latitude",
      name: "latitude",
      originalDataType: "DOUBLE",
      detectedDataType: "DOUBLE",
      dataType: "double",
      columnIdx: 2,
    },
  },
  {
    key: "longitude",
    defaults: {
      id: LOCATED_LONGITUDE_COLUMN_ID,
      originalName: "longitude",
      name: "longitude",
      originalDataType: "DOUBLE",
      detectedDataType: "DOUBLE",
      dataType: "double",
      columnIdx: 3,
    },
  },
  {
    key: "match",
    defaults: {
      id: LOCATED_MATCH_COLUMN_ID,
      originalName: "location_match",
      name: "location_match",
      originalDataType: "VARCHAR",
      detectedDataType: "VARCHAR",
      dataType: "varchar",
      columnIdx: 4,
    },
  },
];

/**
 * Builds one `DatasetColumn.T` scoped to the shared located dataset and
 * workspace UUIDs, with any fields overridable by the caller.
 */
export function makeLocatedColumnForTest(
  overrides: Readonly<Partial<DatasetColumn.T>> = {},
): DatasetColumn.T {
  const originalName = overrides.originalName ?? "street";
  const name = overrides.name ?? originalName;
  return Model.make("DatasetColumn", {
    id: LOCATED_STREET_COLUMN_ID,
    datasetId: LOCATED_DATASET_ID,
    workspaceId: LOCATED_WORKSPACE_ID,
    createdAt: FIXTURE_TIMESTAMP,
    updatedAt: FIXTURE_TIMESTAMP,
    originalDataType: "VARCHAR",
    detectedDataType: "VARCHAR",
    dataType: "varchar",
    description: undefined,
    columnIdx: 0,
    dictionaryBindingId: undefined,
    ...overrides,
    originalName,
    name,
  });
}

/**
 * Builds the default five catalog columns of a located dataset (`street`,
 * `city`, `latitude`, `longitude`, and `location_match`) whose IDs align with
 * `makeLocationSettingsForTest`.
 */
export function makeLocatedColumnsForTest(
  overrides: Readonly<LocatedColumnsOverrides> = {},
): DatasetColumn.T[] {
  const scope = {
    datasetId: overrides.datasetId ?? LOCATED_DATASET_ID,
    workspaceId: overrides.workspaceId ?? LOCATED_WORKSPACE_ID,
  };
  return DEFAULT_LOCATED_COLUMN_SPECS.map((spec) => {
    return makeLocatedColumnForTest({
      ...scope,
      ...spec.defaults,
      ...overrides[spec.key],
    });
  });
}

/**
 * Builds a `DatasetGeocodingBinding.T` aligned with the default address and
 * location column IDs from `makeLocatedColumnsForTest`.
 */
export function makeLocationSettingsForTest(
  overrides: Readonly<Partial<DatasetGeocodingBinding.T>> = {},
): DatasetGeocodingBinding.T {
  return Model.make("DatasetGeocodingBinding", {
    id: LOCATION_SETTINGS_ID,
    workspaceId: LOCATED_WORKSPACE_ID,
    datasetId: LOCATED_DATASET_ID,
    addressColumnIds: [LOCATED_STREET_COLUMN_ID, LOCATED_CITY_COLUMN_ID],
    countryCode: "gb",
    language: "en",
    latitudeColumnId: LOCATED_LATITUDE_COLUMN_ID,
    longitudeColumnId: LOCATED_LONGITUDE_COLUMN_ID,
    matchColumnId: LOCATED_MATCH_COLUMN_ID,
    consentedAt: FIXTURE_TIMESTAMP,
    consentedBy: LOCATED_USER_ID,
    createdAt: FIXTURE_TIMESTAMP,
    updatedAt: FIXTURE_TIMESTAMP,
    ...overrides,
  });
}

/**
 * Builds one `GeocodedAddress.T` scoped to the shared located dataset and
 * workspace UUIDs, defaulting to a fictitious address-precision match.
 */
export function makeFoundLocationForTest(
  overrides: Readonly<Partial<GeocodedAddress.T>> = {},
): GeocodedAddress.T {
  return Model.make("GeocodedAddress", {
    id: FOUND_LOCATION_ID,
    workspaceId: LOCATED_WORKSPACE_ID,
    datasetId: LOCATED_DATASET_ID,
    addressKey: "221b baker st, london",
    addressText: "221B Baker St, London",
    status: "found",
    source: "provider",
    latitude: 51.5237,
    longitude: -0.1585,
    precision: "address",
    matchedLevel: 0,
    matchedLabel: "221B Baker St, London, UK",
    confidence: 0.95,
    createdAt: FIXTURE_TIMESTAMP,
    updatedAt: FIXTURE_TIMESTAMP,
    ...overrides,
  });
}
