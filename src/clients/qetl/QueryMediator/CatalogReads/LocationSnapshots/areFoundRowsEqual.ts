import { objectKeys } from "@avandar/utils";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { LocationSnapshotValue } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots.types";

function _isFoundRows(
  value: LocationSnapshotValue,
): value is readonly GeocodedAddress.T[] {
  return Array.isArray(value);
}

function _hasEqualFields(
  options: Readonly<{ priorRow: GeocodedAddress.T; row: GeocodedAddress.T }>,
): boolean {
  const { priorRow, row } = options;
  const fields = objectKeys(priorRow);
  return (
    fields.length === objectKeys(row).length &&
    fields.every((field) => {
      return (
        Object.hasOwn(row, field) && Object.is(row[field], priorRow[field])
      );
    })
  );
}

/**
 * Whether two snapshots hold the same found locations in the same order, with
 * every field of every row equal. Any snapshot that is not a list of found
 * locations counts as different.
 *
 * Called by `stageLocationSnapshotPublication`, through its epoch check, to
 * tell a changed answer from one that confirms rows earlier readers used.
 */
export function areFoundRowsEqual(
  options: Readonly<{
    priorValue: LocationSnapshotValue;
    value: LocationSnapshotValue;
  }>,
): boolean {
  const { priorValue, value } = options;
  return (
    _isFoundRows(priorValue) &&
    _isFoundRows(value) &&
    priorValue.length === value.length &&
    value.every((row, index) => {
      return _hasEqualFields({ priorRow: priorValue[index]!, row });
    })
  );
}
