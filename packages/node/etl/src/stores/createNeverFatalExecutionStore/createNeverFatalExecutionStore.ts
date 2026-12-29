import { SYSTEM_CLOCK } from "@etl/EtlEngine/crawlMetrics/crawlMetrics";
import { createWriteThrottle } from "@etl/EtlEngine/writeThrottle/createWriteThrottle";
import type { EtlClock } from "@etl/EtlEngine/EtlEngine.types";
import type { ExecutionStore } from "@etl/stores/ExecutionStore.types";

type _RetryTransient = <T>(request: () => Promise<T>) => Promise<T>;

function _describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function _runRetryOrWarn({
  retryTransient,
  warn,
  run,
  contextLabel,
}: {
  retryTransient: _RetryTransient;
  warn: (message: string) => void;
  run: () => Promise<void>;
  contextLabel: string;
}): Promise<boolean> {
  try {
    await retryTransient(run);
    return true;
  } catch (error: unknown) {
    warn(`${contextLabel}: ${_describeError(error)}`);
    return false;
  }
}

function _createAttempt(options: {
  warn: (message: string) => void;
  clock?: EtlClock;
}): (run: () => Promise<void>, contextLabel: string) => Promise<boolean> {
  const { warn, clock } = options;
  const { retryTransient } = createWriteThrottle({
    clock: clock ?? SYSTEM_CLOCK,
  });
  return (run, contextLabel) => {
    return _runRetryOrWarn({ retryTransient, warn, run, contextLabel });
  };
}

/**
 * Wraps an execution store so recording can never fail or stop the command
 * it records. A call that fails transiently is retried as a crawl's store
 * requests are (see `createWriteThrottle`), so a run that slowed the
 * database down is still recorded. A call that still fails is passed to
 * `warn` and swallowed. A failed
 * `start` turns the rest into no-ops, since there is no row to add to, and
 * only the first `finish` is recorded. A wrapper tracks one execution, so
 * create one per execution.
 *
 * @param options.store - The store to record through.
 * @param options.warn - Told about each failure, such as `console.warn`.
 * @param options.clock - Paces retries through its `sleep`. Defaults to
 *   `SYSTEM_CLOCK`.
 */
export function createNeverFatalExecutionStore(options: {
  store: ExecutionStore;
  warn: (message: string) => void;
  clock?: EtlClock;
}): ExecutionStore {
  const { store, warn, clock } = options;
  const state = { isStarted: false, isFinished: false };
  const attempt = _createAttempt({ warn, clock });

  return {
    start: async (execution) => {
      const label = `Could not record the start of pipeline execution ${execution.id}, so it is not recorded`;
      if (
        await attempt(() => {
          return store.start(execution);
        }, label)
      ) {
        state.isStarted = true;
      }
    },
    recordScope: async (scopeArgs) => {
      if (!state.isStarted || state.isFinished) {
        return;
      }
      const { driveKey, scopeKey } = scopeArgs.scope;
      const label = `Could not record ${driveKey} [${scopeKey}] of pipeline execution ${scopeArgs.executionId}`;
      await attempt(() => {
        return store.recordScope(scopeArgs);
      }, label);
    },
    finish: async (finishArgs) => {
      if (!state.isStarted || state.isFinished) {
        return;
      }
      state.isFinished = true;
      const label = `Could not record the end of pipeline execution ${finishArgs.executionId}`;
      await attempt(() => {
        return store.finish(finishArgs);
      }, label);
    },
  };
}
