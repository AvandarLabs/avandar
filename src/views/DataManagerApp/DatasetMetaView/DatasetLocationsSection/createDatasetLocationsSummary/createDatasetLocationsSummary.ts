import { objectKeys } from "@avandar/utils";
import {
  LOCATION_MATCH_NOT_FOUND,
  LOCATION_MATCH_PLACED_BY_HAND,
  LocationLookup,
} from "@/clients/qetl/QueryMediator/datasetLocations/LocationLookup/LocationLookup";
import { getLocationAddressColumns } from "@/lib/locations/getLocationAddressColumns/getLocationAddressColumns";
import { getCountryNameFromCodeAndLanguage } from "@/views/DataManagerApp/FindLocationsModal/countryOptions/countryOptionHelpers";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";

/** How well one address matched: a value of `location_match`. */
export type LocationMatch =
  | NonNullable<GeocodedAddress.T["precision"]>
  | typeof LOCATION_MATCH_PLACED_BY_HAND
  | typeof LOCATION_MATCH_NOT_FOUND;

/**
 * Every `location_match` value, in the order the section lists them: the
 * precisions best first, then placed by hand, then not found. A record, so
 * that a new precision does not compile until it is listed here.
 */
const LOCATION_MATCHES: Record<LocationMatch, true> = {
  address: true,
  street: true,
  district: true,
  region: true,
  [LOCATION_MATCH_PLACED_BY_HAND]: true,
  [LOCATION_MATCH_NOT_FOUND]: true,
};

/** What the dataset page's Locations section shows. */
export type DatasetLocationsSummary = {
  /** Counts by match quality, best match first, without empty ones. */
  matchCounts: Array<{ match: LocationMatch; count: number }>;
  /** How many addresses have a stored result, found or not. */
  addressCount: number;
  /**
   * Display names of the address columns still in the dataset, most specific
   * first.
   */
  addressColumnNames: string[];
  /** How many address columns in the settings are no longer in the dataset. */
  missingAddressColumnCount: number;
  countryName: string;
  /**
   * Who agreed to find locations, or undefined if they are no longer a
   * member.
   */
  setUpByName: string | undefined;
  setUpAt: Date;
};

/** What `createDatasetLocationsSummary` reads. */
type DatasetLocationsSummaryInputs = {
  binding: {
    addressColumnIds: readonly string[];
    countryCode: string;
    consentedBy: string;
    consentedAt: Date | string;
  };
  results: readonly GeocodedAddress.T[];
  columns: ReadonlyArray<{ id: string; name: string }>;
  members: ReadonlyArray<{
    userId: string;
    displayName: string;
    fullName: string;
  }>;
  /** The reader's language, for the country's name. */
  displayLanguage: string;
};

function _countByMatch(
  results: readonly GeocodedAddress.T[],
): DatasetLocationsSummary["matchCounts"] {
  // The same match the dataset's `location_match` column shows. A value
  // outside the order, such as a found row with no precision, is left out
  // of the list but still counts toward `addressCount`.
  const matches = results.map((result) => {
    return LocationLookup.toLocationMatch(result);
  });
  return objectKeys(LOCATION_MATCHES)
    .map((match) => {
      const count = matches.filter((resultMatch) => {
        return resultMatch === match;
      }).length;
      return { match, count };
    })
    .filter(({ count }) => {
      return count > 0;
    });
}

/**
 * Builds what the dataset page's Locations section shows from a dataset's
 * location settings, its found-location rows, its columns, and the
 * workspace's members: counts by match quality, the address columns and
 * country read, and who set it up and when.
 */
export function createDatasetLocationsSummary(
  inputs: Readonly<DatasetLocationsSummaryInputs>,
): DatasetLocationsSummary {
  const { binding, results, columns, members } = inputs;
  const { addressColumns, missingColumnCount } = getLocationAddressColumns({
    addressColumnIds: binding.addressColumnIds,
    columns,
  });
  const setUpBy = members.find((member) => {
    return member.userId === binding.consentedBy;
  });
  return {
    matchCounts: _countByMatch(results),
    addressCount: results.length,
    addressColumnNames: addressColumns.map((column) => {
      return column.name;
    }),
    missingAddressColumnCount: missingColumnCount,
    countryName: getCountryNameFromCodeAndLanguage({
      countryCode: binding.countryCode,
      language: inputs.displayLanguage,
    }),
    // An empty display name falls back to the full name, and two empty
    // names to no name at all.
    setUpByName: setUpBy?.displayName || setUpBy?.fullName || undefined,
    setUpAt: new Date(binding.consentedAt),
  };
}
