import { prop } from "@avandar/utils";
import type {
  CatalogFitFixture,
  CatalogFitRunner,
  CatalogFitScheduler,
  CatalogFitSnapshot,
} from "./catalogFitReport.types";

const DEFAULT_CHUNK_SIZE = 4;

const BROWSER_IDLE_DELAY_MS = 120;
const BROWSER_IDLE_TIMEOUT_MS = 500;

const DEFAULT_SCHEDULER: CatalogFitScheduler = {
  schedule: (run) => {
    if (typeof window === "undefined") {
      return Number(setTimeout(run, 0));
    }
    if (typeof window.requestIdleCallback === "function") {
      return window.requestIdleCallback(run, {
        timeout: BROWSER_IDLE_TIMEOUT_MS,
      });
    }
    return Number(setTimeout(run, BROWSER_IDLE_DELAY_MS));
  },
  cancel: (handle) => {
    if (
      typeof window !== "undefined" &&
      typeof window.cancelIdleCallback === "function"
    ) {
      window.cancelIdleCallback(handle);
      return;
    }
    clearTimeout(handle);
  },
};

type RunnerState = {
  activeToken: number;
  pendingHandle?: number;
  remaining: CatalogFitFixture[];
  snapshot: CatalogFitSnapshot;
};

type ScheduleChunkOptions = {
  state: RunnerState;
  token: number;
  chunkSize: number;
  scheduler: CatalogFitScheduler;
  onUpdate: (snapshot: Readonly<CatalogFitSnapshot>) => void;
};

type CreateCatalogFitRunnerOptions = {
  chunkSize?: number;
  scheduler?: CatalogFitScheduler;
  onUpdate: (snapshot: Readonly<CatalogFitSnapshot>) => void;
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
    failedExamples: [],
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
  const newFailures = options.batch.flatMap(({ check, ...fixture }) => {
    const issues = check().slice(0, 3);
    return issues.length ? [{ ...fixture, issues }] : [];
  });
  const checked = options.snapshot.checked + options.batch.length;
  const failedExamples = [...options.snapshot.failedExamples, ...newFailures];
  const failedIds = failedExamples.map(prop("id"));
  return {
    revision: options.snapshot.revision,
    total: options.snapshot.total,
    checked,
    pending: options.remainingCount,
    failed: failedIds.length,
    failedIds,
    failedExamples,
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

function _scheduleChunk(options: Readonly<ScheduleChunkOptions>): void {
  const { state, token, chunkSize, scheduler, onUpdate } = options;
  state.pendingHandle = scheduler.schedule(() => {
    if (token !== state.activeToken) {
      return;
    }
    state.pendingHandle = undefined;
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
  options: Readonly<CreateCatalogFitRunnerOptions>,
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
