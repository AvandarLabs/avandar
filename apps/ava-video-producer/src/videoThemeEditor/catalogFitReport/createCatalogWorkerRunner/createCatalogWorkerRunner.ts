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

/**
 * The mutable state of one runner: the worker running the current pass, the
 * token that marks that pass as current, and the latest snapshot.
 */
type RunnerState = {
  worker: CatalogWorker | undefined;
  runToken: number;
  snapshot: CatalogFitSnapshot;
};

type StartRunOptions = Readonly<{
  options: Readonly<Options>;
  state: RunnerState;
  fallback: CatalogFitRunner;
  revision: string;
  fixtures: readonly CatalogFitFixture[];
}>;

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

/**
 * Starts one pass on a worker, or on the local fallback when no worker can
 * run every fixture. Returns the snapshot the pass starts with.
 */
function _startRun({
  options,
  state,
  fallback,
  revision,
  fixtures,
}: StartRunOptions): CatalogFitSnapshot {
  const descriptors = _getDescriptors(fixtures);
  const canUseWorker =
    (options.createWorker !== undefined || typeof Worker !== "undefined") &&
    descriptors.every((descriptor) => {
      return descriptor.options !== undefined;
    });
  if (!canUseWorker) {
    state.snapshot = fallback.start({ revision, fixtures });
    return state.snapshot;
  }
  state.snapshot = _createPendingSnapshot({ revision, total: fixtures.length });
  if (fixtures.length === 0) {
    return state.snapshot;
  }
  const activeToken = state.runToken;
  const worker = options.createWorker?.() ?? _createDefaultWorker();
  state.worker = worker;
  _runInWorker({
    worker,
    revision,
    descriptors,
    chunkSize: options.chunkSize,
    isCurrent: () => {
      return activeToken === state.runToken;
    },
    onSnapshot: (updated) => {
      state.snapshot = updated;
      options.onUpdate(state.snapshot);
    },
  });
  return state.snapshot;
}

/** Runs catalog fixtures in a worker, with a local fallback. */
export function createCatalogWorkerRunner(
  options: Readonly<Options>,
): CatalogFitRunner {
  const state: RunnerState = {
    worker: undefined,
    runToken: 0,
    snapshot: _createPendingSnapshot({ revision: "", total: 0 }),
  };
  const fallback = createCatalogFitRunner({
    ...options,
    onUpdate: (updated) => {
      state.snapshot = { ...updated };
      options.onUpdate(updated);
    },
  });
  const cancel = () => {
    state.runToken += 1;
    state.worker?.terminate();
    state.worker = undefined;
    fallback.cancel();
  };
  const start: CatalogFitRunner["start"] = ({ revision, fixtures }) => {
    cancel();
    return _startRun({ options, state, fallback, revision, fixtures });
  };
  return {
    start,
    cancel,
    getSnapshot: () => {
      return state.snapshot;
    },
    getPendingJobCount: () => {
      return state.snapshot.pending;
    },
  };
}
