import { afterEach } from "vitest";

/**
 * Lets the worker's event loop turn between tests.
 *
 * The integration tests run `oxlint` and `tsc` through `spawnSync`, so each
 * test blocks the worker. Vitest only awaits settled promises between
 * synchronous tests, which never reaches the poll phase, so the worker cannot
 * read the replies to its `onTaskUpdate` calls until the whole file ends. A
 * file that runs longer than Vitest's 60 second RPC timeout then fails with
 * `Timeout calling "onTaskUpdate"` even though every test passed.
 * `setImmediate` runs after the poll phase, so each reply is read before the
 * next test starts.
 */
afterEach(() => {
  return new Promise<void>((resolve) => {
    setImmediate(resolve);
  });
});
