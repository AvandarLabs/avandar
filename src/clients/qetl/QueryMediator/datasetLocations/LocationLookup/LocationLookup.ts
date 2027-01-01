import { hashTextPayload } from "$/utils/privacy/sessionSecretUtils";
import { getGeocodingBindingRevision } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { DatasetLocationColumns } from "@/clients/qetl/QueryMediator/datasetLocations/getDatasetLocationColumns/getDatasetLocationColumns";

const LOOKUP_CSV_HEADER = "address_key,latitude,longitude,location_match";
const CSV_QUOTE_PATTERN = /[",\r\n]/;

/** Stored `location_match` value for a location placed by hand. */
export const LOCATION_MATCH_PLACED_BY_HAND = "placed by hand" as const;

/** Stored `location_match` value for an address whose lookup found no match. */
export const LOCATION_MATCH_NOT_FOUND = "not found" as const;

/**
 * Projection stamp sentinel used when a dataset's location lookup has not been
 * read yet, distinct from any stamp built for a loaded or empty lookup.
 */
export const UNREAD_LOCATIONS_STAMP = "unread" as const;

function _toLocationMatch(
  address: Readonly<GeocodedAddress.T>,
): string | undefined {
  if (address.source === "manual") {
    return LOCATION_MATCH_PLACED_BY_HAND;
  }
  if (address.status === "not_found") {
    return LOCATION_MATCH_NOT_FOUND;
  }
  return address.precision;
}

function _escapeCsvField(value: string): string {
  if (!CSV_QUOTE_PATTERN.test(value)) {
    return value;
  }
  return `"${value.replaceAll('"', '""')}"`;
}

function _formatCoordinate(value: number | undefined): string {
  if (value === undefined || !Number.isFinite(value)) {
    return "";
  }
  return Object.is(value, -0) ? "0" : String(value);
}

function _formatCsvRow(address: Readonly<GeocodedAddress.T>): string {
  const matchValue = _toLocationMatch(address);
  return [
    _escapeCsvField(address.addressKey),
    _formatCoordinate(address.latitude),
    _formatCoordinate(address.longitude),
    matchValue === undefined ? "" : _escapeCsvField(matchValue),
  ].join(",");
}

function _buildCsvText(
  addresses: ReadonlyArray<Readonly<GeocodedAddress.T>>,
): string {
  if (addresses.length === 0) {
    return LOOKUP_CSV_HEADER;
  }
  return [LOOKUP_CSV_HEADER, ...addresses.map(_formatCsvRow)].join("\n");
}

function _buildRowRevisions(
  addresses: ReadonlyArray<Readonly<GeocodedAddress.T>>,
): ReadonlyArray<readonly [string, string, string, string, string]> {
  return [...addresses]
    .sort((left, right) => {
      if (left.id < right.id) {
        return -1;
      }
      if (left.id > right.id) {
        return 1;
      }
      return 0;
    })
    .map((address) => {
      return [
        address.id,
        address.updatedAt,
        address.status,
        address.source,
        address.precision ?? "",
      ] as const;
    });
}

function _buildStamp(
  options: Readonly<{
    binding: Readonly<DatasetGeocodingBinding.T>;
    locationColumns: DatasetLocationColumns;
    addresses: ReadonlyArray<Readonly<GeocodedAddress.T>>;
  }>,
): string {
  const { binding, locationColumns, addresses } = options;
  const maxUpdatedAt = addresses.reduce((currentMax, address) => {
    return address.updatedAt > currentMax ? address.updatedAt : currentMax;
  }, "");
  return JSON.stringify([
    getGeocodingBindingRevision(binding),
    [...locationColumns.addressColumnOriginalNames],
    [
      locationColumns.outputColumnNames.latitude,
      locationColumns.outputColumnNames.longitude,
      locationColumns.outputColumnNames.locationMatch,
    ],
    addresses.length,
    maxUpdatedAt,
    _buildRowRevisions(addresses),
  ]);
}

/**
 * The stamp is as long as its dataset has found addresses, and every saved
 * query's stored entry keeps a copy, so what gets kept is its digest.
 */
async function _digestStamp(stamp: string): Promise<string> {
  return await hashTextPayload(stamp);
}

/**
 * Formats found-location rows into match labels, RFC-4180 CSV lookup payloads,
 * and deterministic PII-free projection stamps.
 *
 * Used by the dataset load pipeline to stage DuckDB location lookups and detect
 * when a dataset's views must reload after binding, column, or row changes.
 */
export const LocationLookup = {
  /** Formats one found-location row into its `location_match` column value. */
  toLocationMatch: _toLocationMatch,
  /** Serializes found-location rows to an RFC-4180 CSV lookup payload. */
  buildCsvText: _buildCsvText,
  /**
   * Builds a deterministic, PII-free projection stamp from binding revision,
   * resolved column names, row count, max update timestamp, and sorted row
   * IDs and revisions.
   */
  buildStamp: _buildStamp,
  /**
   * The SHA-256 hex digest of a stamp: one short length for any row count, and
   * different whenever the stamp is.
   */
  digestStamp: _digestStamp,
};
