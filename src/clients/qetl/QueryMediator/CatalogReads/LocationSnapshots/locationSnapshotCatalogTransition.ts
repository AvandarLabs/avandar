/**
 * Catalog-only cache transition preservation helpers for
 * `locationSnapshotCacheObserver`, keeping ordinary confirmed-unbound datasets
 * stable across reconnect invalidation and desktop mirror-refresh events.
 */

import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import {
  getCatalogOnlyCacheTransitionId,
  isInCatalogOnlyCacheTransition,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationScopeState";
import {
  getDatasetFoundEpoch,
  getDatasetSnapshotEpoch,
  getKnownBindingRevision,
  invalidateLocationProjection,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/locationSnapshotState";
import { EMPTY_FOUND_LOCATIONS } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/locationSnapshotValidation";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type {
  LocationSnapshotKind,
  LocationSnapshotProof,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots.types";

const preservedOrdinaryUnboundDatasetIds = new Set<Dataset.Id>();
let activeCatalogTransitionId: number | undefined;

function _syncCatalogTransitionTracking(): boolean {
  const transitionId = getCatalogOnlyCacheTransitionId();
  if (transitionId === undefined) {
    activeCatalogTransitionId = undefined;
    preservedOrdinaryUnboundDatasetIds.clear();
    return false;
  }
  if (activeCatalogTransitionId !== transitionId) {
    activeCatalogTransitionId = transitionId;
    preservedOrdinaryUnboundDatasetIds.clear();
  }
  return true;
}

/** Clears transient ordinary-unbound tracking after a catalog transition. */
export function resetCatalogTransitionTracking(): void {
  activeCatalogTransitionId = undefined;
  preservedOrdinaryUnboundDatasetIds.clear();
}

/** Marks a DuckDB projection stale unless preserved on catalog refresh. */
export function invalidateProjectionForCacheEvent(datasetId: Dataset.Id): void {
  if (isInCatalogOnlyCacheTransition()) {
    if (LocationReadScope.getTrackedJoinedDatasetIds().includes(datasetId)) {
      invalidateLocationProjection(datasetId);
    }
    return;
  }
  invalidateLocationProjection(datasetId);
}

/**
 * Reports whether `datasetId` is an ordinary unjoined dataset, confirmed
 * unbound (whatever its epochs) or with settings never yet published, whose
 * snapshot epochs should remain unchanged across the active catalog-only cache
 * transition (including paired `setState` + `removed` notifications and cached
 * unbound empty found queries).
 */
export function isOrdinaryUnboundCatalogTransition(
  options: Readonly<{
    datasetId: Dataset.Id;
    kind: LocationSnapshotKind;
    queryProof?: LocationSnapshotProof;
  }>,
): boolean {
  if (!_syncCatalogTransitionTracking()) {
    return false;
  }
  const { datasetId, kind, queryProof } = options;
  const knownRevision = getKnownBindingRevision(datasetId);
  if (
    LocationReadScope.getTrackedJoinedDatasetIds().includes(datasetId) ||
    (knownRevision !== null &&
      (getDatasetSnapshotEpoch(datasetId) !== 0 ||
        getDatasetFoundEpoch(datasetId) !== 0))
  ) {
    return false;
  }
  if (preservedOrdinaryUnboundDatasetIds.has(datasetId)) {
    return true;
  }
  const isConfirmedUnbound = knownRevision === null;
  // Zero epochs and no known revision mean no settings were ever published,
  // so no query holds a proof to retire. Advancing here would only make a
  // later reconnect drop the view of a dataset that turns out to be unbound.
  const isUnpublishedBinding =
    kind === "binding" && knownRevision === undefined;
  const isUnboundEmptyFound =
    kind === "found" &&
    queryProof !== undefined &&
    queryProof.datasetId === datasetId &&
    queryProof.bindingRevision === null &&
    queryProof.snapshotValue === EMPTY_FOUND_LOCATIONS;
  if (isConfirmedUnbound || isUnpublishedBinding || isUnboundEmptyFound) {
    preservedOrdinaryUnboundDatasetIds.add(datasetId);
    return true;
  }
  return false;
}
