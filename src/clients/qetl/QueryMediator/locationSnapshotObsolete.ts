/**
 * Consumption-proof obsolescence error, retirement tracking, and assertion
 * helpers shared by `queryScopeGuards`, `loadRelationBytes`, and
 * `queryRunner`.
 */

import { LocationSnapshots } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetLocationSnapshotProofs } from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/loadDatasetLocations";

const retiredObsoleteSnapshotErrors =
  new WeakSet<LocationSnapshotObsoleteError>();

/**
 * Thrown when a consumed location binding or found-rows snapshot becomes
 * obsolete before a leased load or query completes.
 */
export class LocationSnapshotObsoleteError extends Error {
  readonly datasetIds: readonly Dataset.Id[];

  constructor(datasetIds: readonly Dataset.Id[]) {
    super("Location snapshot became obsolete before query completion");
    this.name = "LocationSnapshotObsoleteError";
    this.datasetIds = Object.freeze([...datasetIds]);
  }
}

/** Marks an obsolete-snapshot error whose views were already retired. */
export function markSnapshotObsoleteErrorRetired(
  error: LocationSnapshotObsoleteError,
): LocationSnapshotObsoleteError {
  retiredObsoleteSnapshotErrors.add(error);
  return error;
}

/** Reports whether an obsolete-snapshot error's views were already retired. */
export function isSnapshotObsoleteErrorRetired(
  error: LocationSnapshotObsoleteError,
): boolean {
  return retiredObsoleteSnapshotErrors.has(error);
}

/**
 * Returns every dataset ID whose recorded binding or found-rows consumption
 * proof is no longer current.
 */
export function getObsoleteSnapshotDatasetIds(
  snapshotProofsByDatasetId:
    | Readonly<Record<string, DatasetLocationSnapshotProofs>>
    | undefined,
): Dataset.Id[] {
  if (snapshotProofsByDatasetId === undefined) {
    return [];
  }
  return Object.entries(snapshotProofsByDatasetId).flatMap(
    ([datasetId, proofs]) => {
      const bindingObsolete =
        proofs.bindingProof !== undefined &&
        !LocationSnapshots.isConsumptionProofCurrent(proofs.bindingProof);
      const foundObsolete =
        proofs.foundProof !== undefined &&
        !LocationSnapshots.isConsumptionProofCurrent(proofs.foundProof);
      return bindingObsolete || foundObsolete ? [datasetId as Dataset.Id] : [];
    },
  );
}

/**
 * Throws `LocationSnapshotObsoleteError` when any recorded binding or
 * found-rows consumption proof is no longer current.
 */
export function assertLocationSnapshotsCurrent(
  snapshotProofsByDatasetId:
    | Readonly<Record<string, DatasetLocationSnapshotProofs>>
    | undefined,
): void {
  const obsoleteIds = getObsoleteSnapshotDatasetIds(snapshotProofsByDatasetId);
  if (obsoleteIds.length > 0) {
    throw new LocationSnapshotObsoleteError(obsoleteIds);
  }
}
