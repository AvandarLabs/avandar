/**
 * Races promises against abort signals so the work loop and job tracker can
 * stop waiting on stalled store calls. Used by `createWorkLoop` and
 * `createRunningJobTracker`.
 */
export const AbortRaceHelpers = {
  /**
   * Resolves with `promise`'s value or `{ aborted: true }` immediately if
   * `signal` is already aborted or aborts before `promise` settles.
   */
  awaitOrAbort: <T>(
    options: Readonly<{ promise: Promise<T>; signal: AbortSignal }>,
  ): Promise<{ aborted: true } | { aborted: false; value: T }> => {
    if (options.signal.aborted) {
      void options.promise.then(
        () => {},
        () => {},
      );
      return Promise.resolve({ aborted: true });
    }
    return new Promise((resolve, reject) => {
      let isSettled = false;
      const onAbort = () => {
        if (isSettled) {
          return;
        }
        isSettled = true;
        resolve({ aborted: true });
      };
      options.signal.addEventListener("abort", onAbort, { once: true });
      void options.promise.then(
        (value) => {
          if (isSettled) {
            return;
          }
          isSettled = true;
          options.signal.removeEventListener("abort", onAbort);
          resolve({ aborted: false, value });
        },
        (error: unknown) => {
          if (isSettled) {
            return;
          }
          isSettled = true;
          options.signal.removeEventListener("abort", onAbort);
          reject(error);
        },
      );
    });
  },

  /**
   * Waits for every promise in `promises` to settle, bounded by `graceMs` and
   * `signal` abort so a hung store call can never block tracker shutdown.
   */
  awaitAllWithBoundedGrace: (
    options: Readonly<{
      promises: ReadonlyArray<Promise<unknown>>;
      signal: AbortSignal;
      graceMs: number;
    }>,
  ): Promise<void> => {
    if (options.signal.aborted || options.promises.length === 0) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      let isSettled = false;
      const done = () => {
        if (isSettled) {
          return;
        }
        isSettled = true;
        clearTimeout(graceTimer);
        options.signal.removeEventListener("abort", done);
        resolve();
      };
      const graceTimer = setTimeout(done, options.graceMs);
      options.signal.addEventListener("abort", done, { once: true });
      void Promise.allSettled(options.promises).then(done);
    });
  },
};
