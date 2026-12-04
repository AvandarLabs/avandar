import type {
  CatalogFitFailure,
  CatalogFitSnapshot,
} from "./catalogFitReport.types";

/** Keeps editor failures stable across progress and equivalent completed runs. */
export function retainCompletedCatalogFailures(
  previous: readonly CatalogFitFailure[],
  snapshot: Readonly<CatalogFitSnapshot>,
): readonly CatalogFitFailure[] {
  if (
    !snapshot.isComplete ||
    !snapshot.revision ||
    JSON.stringify(previous) === JSON.stringify(snapshot.failedExamples)
  )
    return previous;
  return snapshot.failedExamples;
}
