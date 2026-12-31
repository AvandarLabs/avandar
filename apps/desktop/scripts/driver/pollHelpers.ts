/* Waits of a driver run for something that another process does. */

import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";

const DEFAULT_TIMEOUT_MS = 30000;
const POLL_INTERVAL_MS = 100;

/** Reads until there is a value, and fails with `failure` after the limit. */
export async function pollUntilDefined<T>(
  options: Readonly<{
    read: () => Promise<T | undefined>;
    failure: string;
    timeoutMs?: number;
  }>,
): Promise<T> {
  const { read, failure, timeoutMs = DEFAULT_TIMEOUT_MS } = options;
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await read();
    if (value !== undefined) {
      return value;
    }
    assert.ok(Date.now() < deadline, failure);
    await wait(POLL_INTERVAL_MS);
  }
}

/** Waits until `isDone` is true, and fails with `failure` after the limit. */
export async function waitUntil(
  options: Readonly<{
    isDone: () => boolean | Promise<boolean>;
    failure: string;
    timeoutMs?: number;
  }>,
): Promise<void> {
  const { isDone, failure, timeoutMs } = options;
  await pollUntilDefined({
    read: async () => {
      return (await isDone()) ? true : undefined;
    },
    failure,
    timeoutMs,
  });
}
