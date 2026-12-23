import { describeErrorForLog } from "@job-server/logging/describeErrorForLog";
import {
  FINISH_MAX_ATTEMPTS,
  FINISH_RETRY_BASE_DELAY_MS,
  SETTLEMENT_TIMEOUT_MS,
} from "@job-server/workLoop/workLoop.constants";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobServerLogger } from "@job-server/logging/JobServerLogger.types";

type RetryJobStoreWriteOptions = {
  jobId: BackgroundJob.Id;
  operation: "finish" | "release";
  write: (signal: AbortSignal) => Promise<void>;
  logger: JobServerLogger;
  maxAttempts?: number;
  baseDelayMs?: number;
  timeoutMs?: number;
};

type AttemptOptions = {
  jobId: BackgroundJob.Id;
  operation: "finish" | "release";
  write: (signal: AbortSignal) => Promise<void>;
  logger: JobServerLogger;
  signal: AbortSignal;
  attempt: number;
  maxAttempts: number;
  baseDelayMs: number;
};

function _waitForBackoff(
  options: Readonly<{ delayMs: number; signal: AbortSignal }>,
): Promise<boolean> {
  if (options.signal.aborted) {
    return Promise.resolve(false);
  }
  if (options.delayMs <= 0) {
    return Promise.resolve(true);
  }
  return new Promise((resolve) => {
    const onAbort = () => {
      clearTimeout(timer);
      resolve(false);
    };
    const timer = setTimeout(() => {
      options.signal.removeEventListener("abort", onAbort);
      resolve(true);
    }, options.delayMs);
    options.signal.addEventListener("abort", onAbort, { once: true });
  });
}

async function _runAttempt(options: Readonly<AttemptOptions>): Promise<void> {
  try {
    await options.write(options.signal);
    return;
  } catch (error) {
    if (options.attempt >= options.maxAttempts || options.signal.aborted) {
      throw error;
    }
    options.logger.warn(
      {
        jobId: options.jobId,
        operation: options.operation,
        attempt: options.attempt,
        maxAttempts: options.maxAttempts,
        ...describeErrorForLog(error),
      },
      "Retrying a failed job settlement write.",
    );
    const delayMs = options.baseDelayMs * 2 ** (options.attempt - 1);
    const canRetry = await _waitForBackoff({
      delayMs,
      signal: options.signal,
    });
    if (!canRetry) {
      throw error;
    }
    await _runAttempt({ ...options, attempt: options.attempt + 1 });
  }
}

/**
 * Retries a claim-fenced `finish` or `release` write up to `maxAttempts`
 * times with short exponential backoff inside a bounded settlement budget.
 *
 * Called by `runClaimedJob` and `createWorkLoop` when settling claimed jobs.
 */
export async function retryJobStoreWrite(
  options: Readonly<RetryJobStoreWriteOptions>,
): Promise<void> {
  const controller = new AbortController();
  const timeoutTimer = setTimeout(() => {
    controller.abort(new DOMException("Settlement timed out.", "TimeoutError"));
  }, options.timeoutMs ?? SETTLEMENT_TIMEOUT_MS);
  try {
    await _runAttempt({
      jobId: options.jobId,
      operation: options.operation,
      write: options.write,
      logger: options.logger,
      signal: controller.signal,
      attempt: 1,
      maxAttempts: options.maxAttempts ?? FINISH_MAX_ATTEMPTS,
      baseDelayMs: options.baseDelayMs ?? FINISH_RETRY_BASE_DELAY_MS,
    });
  } finally {
    clearTimeout(timeoutTimer);
  }
}
