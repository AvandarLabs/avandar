/** How many calls of one kind the copy command has running at the same time. */
export const MAX_PARALLEL_CALLS = 8;

/**
 * Makes a runner that starts at most `maxRunning` calls at a time. A call past
 * that waits for one to finish. Wrap only the call itself, never work that
 * makes further calls through the same runner, or they wait for each other.
 */
export function limitParallel(
  maxRunning: number,
): <Result>(call: () => PromiseLike<Result>) => Promise<Result> {
  const waiting: Array<() => void> = [];
  let numRunning = 0;
  return async <Result>(call: () => PromiseLike<Result>): Promise<Result> => {
    if (numRunning < maxRunning) {
      numRunning += 1;
    } else {
      await new Promise<void>((resolve) => {
        waiting.push(resolve);
      });
    }
    try {
      return await call();
    } finally {
      // The next one takes over this place, so the count stays as it is
      const startNext = waiting.shift();
      if (startNext) {
        startNext();
      } else {
        numRunning -= 1;
      }
    }
  };
}
