import { noop } from "@avandar/utils";

/** Runs the changes of one client in the order in which they were requested. */
export type LocalQueue = {
  /** Runs a change after the earlier changes to the same record. */
  runForKey: <T>(key: string, task: () => Promise<T>) => Promise<T>;
  /** Runs a change after all earlier ones and before all later ones. */
  runAlone: <T>(task: () => Promise<T>) => Promise<T>;
};

/** Creates the queue that orders the changes of one client. */
export function createLocalQueue(): LocalQueue {
  const tails = new Map<string, Promise<void>>();
  let lastRunAlone: Promise<void> = Promise.resolve();
  return {
    runForKey: (key, task) => {
      const result = (tails.get(key) ?? lastRunAlone).then(task);
      const tail: Promise<void> = result.then(noop, noop).then(() => {
        if (tails.get(key) === tail) {
          tails.delete(key);
        }
      });
      tails.set(key, tail);
      return result;
    },
    runAlone: (task) => {
      const result = Promise.all([lastRunAlone, ...tails.values()]).then(task);
      tails.clear();
      lastRunAlone = result.then(noop, noop);
      return result;
    },
  };
}
