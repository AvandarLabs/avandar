import { noop } from "@avandar/utils";

/** Runs the tasks of one cache in order. */
export type SerialQueue = {
  run: <T>(task: () => Promise<T>) => Promise<T>;
  isIdle: () => boolean;
  /** Resolves when the tasks requested so far have finished. */
  waitForTasks: () => Promise<void>;
};

/**
 * Runs one task at a time. An idle queue starts a task immediately. With
 * `isImmediate` every task does, for storage that finishes before the call
 * returns: closing the page right after a change then never loses it.
 */
export function createSerialQueue(
  options: Readonly<{ isImmediate: boolean; onIdle: () => void }>,
): SerialQueue {
  const { isImmediate, onIdle } = options;
  let pendingCount = 0;
  let tail: Promise<void> = Promise.resolve();
  return {
    run: (task) => {
      const result =
        isImmediate || pendingCount === 0 ? task() : tail.then(task);
      pendingCount += 1;
      tail = Promise.all([tail, result.then(noop, noop)]).then(() => {
        pendingCount -= 1;
        if (pendingCount === 0) {
          onIdle();
        }
      });
      return result;
    },
    isIdle: () => {
      return pendingCount === 0;
    },
    waitForTasks: () => {
      return tail;
    },
  };
}
