import type {
  CatalogFitFixture,
  CatalogFitRunner,
  CatalogFitScheduler,
  CatalogFitSnapshot,
} from "./CatalogFitReport.types";

const DEFAULT_CHUNK_SIZE = 4;

const DEFAULT_SCHEDULER: CatalogFitScheduler = {
  schedule: (run) => {
    return Number(setTimeout(run, 0));
  },
  cancel: (handle) => {
    clearTimeout(handle);
  },
};

type RunnerState = {
  activeToken: number;
  pendingHandle?: number;
  remaining: readonly CatalogFitFixture[];
  snapshot: CatalogFitSnapshot;
};

function _makeInitialSnapshot(
  options: Readonly<{ revision: string; total: number }>,
): CatalogFitSnapshot {
  return {
    revision: options.revision,
    total: options.total,
    checked: 0,
    pending: options.total,
    failed: 0,
    failedIds: [],
    isComplete: options.total === 0,
  };
}

function _evaluateChunk(
  options: Readonly<{
    snapshot: Readonly<CatalogFitSnapshot>;
    batch: readonly CatalogFitFixture[];
    remainingCount: number;
  }>,
): CatalogFitSnapshot {
  const newFailedIds = options.batch.reduce<string[]>((ids, fixture) => {
    return fixture.check() ? ids : [...ids, fixture.id];
  }, []);
  const checked = options.snapshot.checked + options.batch.length;
  const failedIds = [...options.snapshot.failedIds, ...newFailedIds];
  return {
    revision: options.snapshot.revision,
    total: options.snapshot.total,
    checked,
    pending: options.remainingCount,
    failed: failedIds.length,
    failedIds,
    isComplete: options.remainingCount === 0,
  };
}

function _cancelRunnerState(
  options: Readonly<{
    state: RunnerState;
    scheduler: Readonly<CatalogFitScheduler>;
  }>,
): void {
  const { state, scheduler } = options;
  state.activeToken += 1;
  if (state.pendingHandle !== undefined) {
    scheduler.cancel(state.pendingHandle);
    state.pendingHandle = undefined;
  }
  state.remaining = [];
}

function _scheduleChunk(
  options: Readonly<{
    state: RunnerState;
    token: number;
    chunkSize: number;
    scheduler: Readonly<CatalogFitScheduler>;
    onUpdate: (snapshot: Readonly<CatalogFitSnapshot>) => void;
  }>,
): void {
  const { state, token, chunkSize, scheduler, onUpdate } = options;
  state.pendingHandle = scheduler.schedule(() => {
    state.pendingHandle = undefined;
    if (token !== state.activeToken) {
      return;
    }
    const batch = state.remaining.slice(0, chunkSize);
    state.remaining = state.remaining.slice(chunkSize);
    state.snapshot = _evaluateChunk({
      snapshot: state.snapshot,
      batch,
      remainingCount: state.remaining.length,
    });
    if (state.remaining.length > 0) {
      _scheduleChunk(options);
    }
    onUpdate(state.snapshot);
  });
}

/**
 * Runs background catalog text-fit checks in non-blocking chunks keyed by
 * draft revision, cancelling superseded work and clearing stale queued jobs so
 * editor controls remain responsive.
 */
export function createCatalogFitRunner(
  options: Readonly<{
    chunkSize?: number;
    scheduler?: Readonly<CatalogFitScheduler>;
    onUpdate: (snapshot: Readonly<CatalogFitSnapshot>) => void;
  }>,
): CatalogFitRunner {
  const chunkSize = Math.max(1, options.chunkSize ?? DEFAULT_CHUNK_SIZE);
  const scheduler = options.scheduler ?? DEFAULT_SCHEDULER;
  const state: RunnerState = {
    activeToken: 0,
    remaining: [],
    snapshot: _makeInitialSnapshot({ revision: "", total: 0 }),
  };
  return {
    start: (startOptions) => {
      _cancelRunnerState({ state, scheduler });
      state.remaining = [...startOptions.fixtures];
      state.snapshot = _makeInitialSnapshot({
        revision: startOptions.revision,
        total: state.remaining.length,
      });
      if (state.remaining.length > 0) {
        _scheduleChunk({
          state,
          token: state.activeToken,
          chunkSize,
          scheduler,
          onUpdate: options.onUpdate,
        });
      }
      return state.snapshot;
    },
    cancel: () => {
      _cancelRunnerState({ state, scheduler });
    },
    getSnapshot: () => {
      return state.snapshot;
    },
    getPendingJobCount: () => {
      return state.remaining.length;
    },
  };
}
