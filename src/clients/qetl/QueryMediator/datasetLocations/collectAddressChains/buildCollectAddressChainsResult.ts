import { prop } from "@avandar/utils";
import { createGeocodeChainFromParts } from "@/clients/qetl/QueryMediator/datasetLocations/createGeocodeChainFromParts/createGeocodeChainFromParts";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type {
  DistinctAddresses,
  DistinctAddressRow,
} from "@/clients/DuckDbClient/readDistinctAddresses/readDistinctAddresses";
import type { CollectAddressChainsResult } from "@/clients/qetl/QueryMediator/QueryMediator.types";

/** Inputs for building filtered chains and full totals from distinct rows. */
export type BuildCollectAddressChainsResultOptions = Readonly<{
  distinctAddresses: Readonly<DistinctAddresses>;
  foundLocations: ReadonlyArray<Readonly<GeocodedAddress.T>>;
  countryName: string;
  onlyMissing: boolean;
  limit: number | undefined;
}>;

function _compareByAddressKey(
  left: Readonly<DistinctAddressRow>,
  right: Readonly<DistinctAddressRow>,
): number {
  if (left.addressKey < right.addressKey) {
    return -1;
  }
  return left.addressKey > right.addressKey ? 1 : 0;
}

/**
 * Computes full physical, distinct, and missing totals across every distinct
 * non-blank address before filtering or limiting, then builds deterministic
 * lookup chains and prototype-safe per-key row counts for the selected slice.
 *
 * Called by `collectAddressChains` after verified distinct-address and
 * found-location snapshots are both in hand.
 */
export function buildCollectAddressChainsResult(
  options: BuildCollectAddressChainsResultOptions,
): CollectAddressChainsResult {
  const { distinctAddresses, foundLocations, countryName, onlyMissing, limit } =
    options;
  const attemptedKeys = new Set<string>(foundLocations.map(prop("addressKey")));
  const sortedRows = [...distinctAddresses.addresses].sort(
    _compareByAddressKey,
  );
  const missingRows = sortedRows.filter((row) => {
    return !attemptedKeys.has(row.addressKey);
  });
  const candidateRows = onlyMissing ? missingRows : sortedRows;
  const selectedRows =
    limit === undefined ? candidateRows : candidateRows.slice(0, limit);
  const chains = selectedRows.map((row) => {
    return createGeocodeChainFromParts({ row, countryName });
  });
  const rowCountByAddressKey = Object.fromEntries(
    selectedRows.map((row) => {
      return [row.addressKey, row.rowCount] as const;
    }),
  );
  return {
    chains,
    rowCountByAddressKey,
    rowCount: distinctAddresses.rowCount,
    distinctAddressCount: sortedRows.length,
    missingAddressCount: missingRows.length,
  };
}
