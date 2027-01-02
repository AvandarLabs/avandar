/** Undoes one thing a test started or created. */
export type Cleanup = () => Promise<void>;

/** What a test has to undo once it ends. */
export type CleanupStack = Readonly<{
  /** Adds one cleanup. Call it as soon as there is something to undo. */
  add: (cleanup: Cleanup) => void;

  /**
   * Runs every cleanup, newest first, including any added meanwhile. One that
   * fails does not stop the rest. Throws the failures together at the end.
   */
  runAll: () => Promise<void>;
}>;

/** Creates an empty stack of cleanups. */
export function createCleanupStack(): CleanupStack {
  const cleanups: Cleanup[] = [];
  return {
    add: (cleanup) => {
      cleanups.push(cleanup);
    },
    runAll: async () => {
      const failures: unknown[] = [];
      let cleanup = cleanups.pop();
      while (cleanup !== undefined) {
        try {
          await cleanup();
        } catch (error) {
          failures.push(error);
        }
        cleanup = cleanups.pop();
      }
      if (failures.length > 0) {
        throw new AggregateError(failures, "[e2e] Cleaning up failed");
      }
    },
  };
}
