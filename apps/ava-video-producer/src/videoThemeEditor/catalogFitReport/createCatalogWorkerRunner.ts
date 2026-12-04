import { createCatalogFitRunner } from "./createCatalogFitRunner";
import { getCatalogFixtureOptions } from "./makeCatalogFitFixturesFromContracts";
import type {
  CatalogFitRunner,
  CatalogFitScheduler,
  CatalogFitSnapshot,
} from "./catalogFitReport.types";

/** Runs catalog fixtures in a worker, with a local fallback. */
export function createCatalogWorkerRunner(
  options: Readonly<{
    onUpdate: (snapshot: Readonly<CatalogFitSnapshot>) => void;
    chunkSize?: number;
    scheduler?: CatalogFitScheduler;
    createWorker?: () => Worker;
  }>,
): CatalogFitRunner {
  let worker: Worker | undefined;
  let token = 0;
  let snapshot: CatalogFitSnapshot = {
    revision: "",
    total: 0,
    checked: 0,
    pending: 0,
    failed: 0,
    failedIds: [],
    failedExamples: [],
    isComplete: true,
  };
  const fallback = createCatalogFitRunner({
    ...options,
    onUpdate: (updated) => {
      snapshot = { ...updated };
      options.onUpdate(updated);
    },
  });
  const cancel = () => {
    token += 1;
    worker?.terminate();
    worker = undefined;
    fallback.cancel();
  };
  return {
    start: ({ revision, fixtures }) => {
      cancel();
      const descriptors = fixtures.map((fixture) => {
        return {
          id: fixture.id,
          options: getCatalogFixtureOptions(fixture),
        };
      });
      if (
        (!options.createWorker && typeof Worker === "undefined") ||
        descriptors.some((entry) => {
          return !entry.options;
        })
      ) {
        snapshot = fallback.start({ revision, fixtures });
        return snapshot;
      }
      snapshot = {
        revision,
        total: fixtures.length,
        checked: 0,
        pending: fixtures.length,
        failed: 0,
        failedIds: [],
        failedExamples: [],
        isComplete: fixtures.length === 0,
      };
      if (!fixtures.length) {
        return snapshot;
      }
      const activeToken = token;
      worker =
        options.createWorker?.() ??
        new Worker(new URL("./catalogFit.worker.ts", import.meta.url), {
          type: "module",
        });
      worker.onmessage = (event: MessageEvent<CatalogFitSnapshot>) => {
        if (activeToken !== token || event.data.revision !== revision) {
          return;
        }
        snapshot = event.data;
        options.onUpdate(snapshot);
      };
      worker.postMessage({
        revision,
        descriptors,
        chunkSize: options.chunkSize,
      });
      return snapshot;
    },
    cancel,
    getSnapshot: () => {
      return snapshot;
    },
    getPendingJobCount: () => {
      return snapshot.pending;
    },
  };
}
