/**
 * The checks a query makes when its result is published: every dataset it
 * reads must have its location columns filled, or verifiably need none.
 */
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DuckDbLocationLoadStatus } from "@/clients/DuckDbClient/DuckDbClient.types";
import type { DatasetLocationsCatalog } from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/loadDatasetLocations";

/** A dataset the query reads could not have its location columns filled. */
export class IncompleteLocationSourcesError extends Error {
  public constructor() {
    super(
      "Cannot publish: location results could not be read for a dataset this dashboard uses. Check your connection, then publish again.",
    );
    this.name = "IncompleteLocationSourcesError";
  }
}

/**
 * Throws unless every dataset is proven to have no location settings, or has
 * settings and found locations that were read and can be joined.
 */
export function assertCompleteLocationCatalog(
  options: Readonly<{
    datasetIds: readonly Dataset.Id[];
    locations: DatasetLocationsCatalog;
  }>,
): void {
  const { datasetIds, locations } = options;
  const isIncomplete = datasetIds.some((datasetId) => {
    const state = locations.stateByDatasetId[datasetId];
    if (state === "unbound") {
      return false;
    }
    return (
      state !== "ready" ||
      locations.locationJoinByDatasetId[datasetId] === undefined
    );
  });
  if (isIncomplete) {
    throw new IncompleteLocationSourcesError();
  }
}

/** Throws when a loaded file lacked the columns its location join needs. */
export function assertRequiredLocationJoinsLoaded(
  statuses: Readonly<Record<string, DuckDbLocationLoadStatus>>,
): void {
  if (Object.values(statuses).includes("missing-inputs")) {
    throw new IncompleteLocationSourcesError();
  }
}
