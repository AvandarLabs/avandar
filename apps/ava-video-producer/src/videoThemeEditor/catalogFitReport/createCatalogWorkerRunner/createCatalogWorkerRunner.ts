import { getCatalogFixtureOptions } from "../catalogFixtureHelpers";
import { createCatalogFitRunner } from "../createCatalogFitRunner";
import type {
  CatalogFitFixture,
  CatalogFitRunner,
  CatalogFitScheduler,
  CatalogFitSnapshot,
} from "../catalogFitReport.types";

/** The part of a `Worker` the runner drives. */
export type CatalogWorker = {
  onmessage: ((event: MessageEvent<CatalogFitSnapshot>) => void) | null;
  postMessage: (message: unknown) => void;
  terminate: () => void;
};

type Options = {
  onUpdate: (snapshot: Readonly<CatalogFitSnapshot>) => void;
  chunkSize?: number;
  scheduler?: CatalogFitScheduler;
  createWorker?: () => CatalogWorker;
};

type WorkerRunOptions = {
  worker: CatalogWorker;
  revision: string;
  descriptors: ReadonlyArray<{ id: string; options: unknown }>;
  chunkSize: number | undefined;
  isCurrent: () => boolean;
  onSnapshot: (snapshot: CatalogFitSnapshot) => void;
};

function _createPendingSnapshot({
  revision,
  total,
}: Readonly<{ revision: string; total: number }>): CatalogFitSnapshot {
  return {
    revision,
    total,
    checked: 0,
    pending: total,
    failed: 0,
    failedIds: [],
    failedExamples: [],
    isComplete: total === 0,
  };
}

function _getDescriptors(fixtures: readonly CatalogFitFixture[]) {
  return fixtures.map((fixture) => {
    return { id: fixture.id, options: getCatalogFixtureOptions(fixture) };
  });
}

function _createDefaultWorker(): CatalogWorker {
  return new Worker(new URL("../catalogFit.worker.ts", import.meta.url), {
    type: "module",
  });
}

function _runInWorker({
  worker,
  revision,
  descriptors,
  chunkSize,
  isCurrent,
  onSnapshot,
}: Readonly<WorkerRunOptions>): void {
  worker.onmessage = (event: MessageEvent<CatalogFitSnapshot>) => {
    if (isCurrent() && event.data.revision === revision) {
      onSnapshot(event.data);
    }
  };
  worker.postMessage({ revision, descriptors, chunkSize });
}

/** Runs catalog fixtures in a worker, with a local fallback. */
export function createCatalogWorkerRunner(
  options: Readonly<Options>,
): CatalogFitRunner {
  let worker: CatalogWorker | undefined;
  let runToken = 0;
  let snapshot = _createPendingSnapshot({ revision: "", total: 0 });
  const fallback = createCatalogFitRunner({
    ...options,
    onUpdate: (updated) => {
      snapshot = { ...updated };
      options.onUpdate(updated);
    },
  });
  const cancel = () => {
    runToken += 1;
    worker?.terminate();
    worker = undefined;
    fallback.cancel();
  };
  const start: CatalogFitRunner["start"] = ({ revision, fixtures }) => {
    cancel();
    const descriptors = _getDescriptors(fixtures);
    const canUseWorker =
      (options.createWorker !== undefined || typeof Worker !== "undefined") &&
      descriptors.every((descriptor) => {
        return descriptor.options !== undefined;
      });
    if (!canUseWorker) {
      snapshot = fallback.start({ revision, fixtures });
      return snapshot;
    }
    snapshot = _createPendingSnapshot({ revision, total: fixtures.length });
    if (fixtures.length === 0) {
      return snapshot;
    }
    const activeToken = runToken;
    worker = options.createWorker?.() ?? _createDefaultWorker();
    _runInWorker({
      worker,
      revision,
      descriptors,
      chunkSize: options.chunkSize,
      isCurrent: () => {
        return activeToken === runToken;
      },
      onSnapshot: (updated) => {
        snapshot = updated;
        options.onUpdate(snapshot);
      },
    });
    return snapshot;
  };
  return {
    start,
    cancel,
    getSnapshot: () => {
      return snapshot;
    },
    getPendingJobCount: () => {
      return snapshot.pending;
    },
  };
}
