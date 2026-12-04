import { createCatalogWorkerRunner } from "./createCatalogWorkerRunner";
import type {
  CatalogFitFixture,
  CatalogFitScheduler,
  CatalogFitSnapshot,
} from "./catalogFitReport.types";

/** Schedules candidate checks individually and cancels all pending checks. */
export function startCatalogFixVerification(
  options: Readonly<{
    fixtures: readonly CatalogFitFixture[];
    scheduler?: CatalogFitScheduler;
    onComplete: (snapshot: Readonly<CatalogFitSnapshot>) => void;
  }>,
): () => void {
  const runner = createCatalogWorkerRunner({
    chunkSize: 1,
    scheduler: options.scheduler,
    onUpdate: (snapshot) => {
      if (snapshot.isComplete) {
        options.onComplete(snapshot);
      }
    },
  });
  const initial = runner.start({
    revision: "catalog-fix",
    fixtures: options.fixtures,
  });
  if (initial.isComplete) {
    options.onComplete(initial);
  }
  return runner.cancel;
}
