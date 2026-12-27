import type { Dataset } from "$/models/datasets/Dataset/Dataset";

/** Thrown when a virtual dataset's SQL reads itself directly or indirectly. */
export class CircularVirtualDatasetDependencyError extends Error {
  readonly datasetId: Dataset.Id;

  constructor(datasetId: Dataset.Id) {
    super(`Virtual dataset '${datasetId}' has a circular dependency`);
    this.name = "CircularVirtualDatasetDependencyError";
    this.datasetId = datasetId;
  }
}
