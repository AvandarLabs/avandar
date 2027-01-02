import { runUntilAborted } from "@/lib/utils/runUntilAborted";

// As long as the client allows a web start or cancel, including its session
// checks.
const WAIT_LIMIT_MS = 45_000;

/**
 * Waits up to 45 seconds for `operation`, then rejects and aborts its signal
 * so a request that was not sent yet is never sent late. Use it for each
 * request around the start of a run, so the run page never waits forever for
 * a server that does not answer.
 */
export async function runWithLimit<Result>(
  operation: (signal: AbortSignal) => Promise<Result>,
): Promise<Result> {
  const limit = new AbortController();
  const timer = setTimeout(() => {
    limit.abort();
  }, WAIT_LIMIT_MS);
  try {
    return await runUntilAborted({
      signal: limit.signal,
      operation: () => {
        return operation(limit.signal);
      },
    });
  } finally {
    clearTimeout(timer);
  }
}
