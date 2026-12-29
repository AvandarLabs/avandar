import {
  armGeocodePollDeadlineTimer,
  isValidGeocodeBatchRecord,
  isValidGeocodeBatchResults,
} from "@job-server/jobHandlers/geocodeDataset/pollGeocodeBatch/pollGeocodeBatchHelpers";
import { AbortRaceHelpers } from "@job-server/workLoop/AbortRaceHelpers/AbortRaceHelpers";
import type { GeocodeLookupResult } from "$/utils/geocoding/geocodeResolution.types";
import type { GeocodeBatchProvider } from "@job-server/jobHandlers/geocodeDataset/GeocodeBatchProvider.types";
import type {
  GeocodeBatchRecord,
  GeocodeDatasetStore,
  GeocodeStoreClaimReadRetryOutcome,
} from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJob.types";

const INITIAL_POLL_WAIT_MS = 5_000;
const MAX_POLL_WAIT_MS = 60_000;

/**
 * Outcome of polling one accepted provider batch under its single original
 * deadline.
 *
 * - `ready`: validated 1:1 provider lookup results for every saved batch text
 * - `cancelled`: polling stopped due to shutdown, ownership loss, or false
 *   progress
 * - `stale`: dataset location settings changed while polling
 * - `failed`: the original deadline expired, submission eligibility failed, or
 *   read retries were exhausted
 */
export type GeocodeBatchPollOutcome =
  | { kind: "ready"; results: GeocodeLookupResult[] }
  | { kind: "cancelled" }
  | { kind: "stale" }
  | { kind: "failed"; reason: "provider_unavailable" };

type PollGeocodeBatchOptions = {
  batch: Readonly<GeocodeBatchRecord>;
  provider: GeocodeBatchProvider;
  store: GeocodeDatasetStore;
  shutdownSignal: AbortSignal;
  checkStillRunning: () => Promise<boolean>;
  sleep: (
    options: Readonly<{ milliseconds: number; signal: AbortSignal }>,
  ) => Promise<void>;
  now: () => number;
};

type PollContext = PollGeocodeBatchOptions & {
  expectedTexts: ReadonlySet<string>;
  deadlineMs: number;
  pollDeadlineController: AbortController;
  attemptSignal: AbortSignal;
};

type BudgetedCallResult<T> =
  | { kind: "ok"; value: T }
  | { kind: "cancelled" }
  | { kind: "expired" }
  | { kind: "error"; error: unknown };

type GuardedReadResult =
  | { kind: "stop"; outcome: GeocodeBatchPollOutcome }
  | { kind: "ok"; value: GeocodeLookupResult[] }
  | { kind: "pending" }
  | { kind: "error" };

function _sampleRemainingBudget(
  context: PollContext,
): { kind: "ok"; remainingMs: number } | { kind: "cancelled" | "expired" } {
  if (context.shutdownSignal.aborted) {
    return { kind: "cancelled" };
  }
  const remainingMs = context.deadlineMs - context.now();
  if (
    context.pollDeadlineController.signal.aborted ||
    !Number.isFinite(remainingMs) ||
    remainingMs <= 0
  ) {
    context.pollDeadlineController.abort();
    return { kind: "expired" };
  }
  return { kind: "ok", remainingMs };
}

async function _awaitBudgetedPromise<T>(
  options: Readonly<{ context: PollContext; promise: Promise<T> }>,
): Promise<BudgetedCallResult<T>> {
  const { context, promise } = options;
  const raced = await AbortRaceHelpers.awaitOrAbort({
    promise,
    signal: context.attemptSignal,
  });
  const postBudget = _sampleRemainingBudget(context);
  if (postBudget.kind !== "ok") {
    return { kind: postBudget.kind };
  }
  if (raced.aborted) {
    context.pollDeadlineController.abort();
    return { kind: "expired" };
  }
  return { kind: "ok", value: raced.value };
}

async function _runWithinBudget<T>(
  options: Readonly<{
    context: PollContext;
    operation: (
      params: Readonly<{ signal: AbortSignal; remainingMs: number }>,
    ) => Promise<T>;
  }>,
): Promise<BudgetedCallResult<T>> {
  const { context, operation } = options;
  const preBudget = _sampleRemainingBudget(context);
  if (preBudget.kind !== "ok") {
    return { kind: preBudget.kind };
  }
  const clearDeadlineTimer = armGeocodePollDeadlineTimer({
    remainingMs: preBudget.remainingMs,
    deadlineMs: context.deadlineMs,
    now: context.now,
    pollDeadlineController: context.pollDeadlineController,
  });
  try {
    const promise = Promise.resolve(
      operation({
        signal: context.attemptSignal,
        remainingMs: preBudget.remainingMs,
      }),
    );
    return await _awaitBudgetedPromise({ context, promise });
  } catch (error: unknown) {
    const stopBudget = _sampleRemainingBudget(context);
    return stopBudget.kind === "ok"
      ? { kind: "error", error }
      : { kind: stopBudget.kind };
  } finally {
    clearDeadlineTimer();
  }
}

function _unwrapBudgetedResult<T>(
  result: BudgetedCallResult<T>,
):
  | { stopped: true; outcome: GeocodeBatchPollOutcome }
  | { stopped: false; value: T } {
  if (result.kind === "cancelled") {
    return { stopped: true, outcome: { kind: "cancelled" } };
  }
  if (result.kind === "expired") {
    return {
      stopped: true,
      outcome: { kind: "failed", reason: "provider_unavailable" },
    };
  }
  if (result.kind === "error") {
    throw result.error;
  }
  return { stopped: false, value: result.value };
}

async function _checkProgress(
  context: PollContext,
): Promise<GeocodeBatchPollOutcome | undefined> {
  const unwrapped = _unwrapBudgetedResult(
    await _runWithinBudget({
      context,
      operation: () => {
        return context.checkStillRunning();
      },
    }),
  );
  if (unwrapped.stopped) {
    return unwrapped.outcome;
  }
  return unwrapped.value ? undefined : { kind: "cancelled" };
}

async function _inspectBatchEligibility(
  context: PollContext,
): Promise<GeocodeBatchPollOutcome | undefined> {
  const unwrapped = _unwrapBudgetedResult(
    await _runWithinBudget({
      context,
      operation: () => {
        return context.store.inspect();
      },
    }),
  );
  if (unwrapped.stopped) {
    return unwrapped.outcome;
  }
  if (unwrapped.value.kind === "lost") {
    return { kind: "cancelled" };
  }
  if (unwrapped.value.kind === "stale") {
    return { kind: "stale" };
  }
  const isAcceptedBatch = unwrapped.value.submissions.some((submission) => {
    return (
      submission.submissionId === context.batch.submissionId &&
      submission.status === "accepted" &&
      submission.providerBatchId === context.batch.batchId
    );
  });
  return isAcceptedBatch
    ? undefined
    : { kind: "failed", reason: "provider_unavailable" };
}

async function _claimReadRetryDecision(
  context: PollContext,
): Promise<"retry" | GeocodeBatchPollOutcome> {
  const unwrapped = _unwrapBudgetedResult(
    await _runWithinBudget({
      context,
      operation: () => {
        return context.store.claimReadRetry(context.batch.submissionId);
      },
    }),
  );
  if (unwrapped.stopped) {
    return unwrapped.outcome;
  }
  const outcomes: Record<
    GeocodeStoreClaimReadRetryOutcome["kind"],
    "retry" | GeocodeBatchPollOutcome
  > = {
    lost: { kind: "cancelled" },
    stale: { kind: "stale" },
    exhausted: { kind: "failed", reason: "provider_unavailable" },
    retry: "retry",
  };
  return outcomes[unwrapped.value.kind];
}

async function _sleepBeforeNextPoll(
  options: Readonly<{ context: PollContext; waitMs: number }>,
): Promise<GeocodeBatchPollOutcome | undefined> {
  const { context, waitMs } = options;
  const unwrapped = _unwrapBudgetedResult(
    await _runWithinBudget({
      context,
      operation: ({ signal, remainingMs }) => {
        return context.sleep({
          milliseconds: Math.min(waitMs, remainingMs),
          signal,
        });
      },
    }),
  );
  return unwrapped.stopped ? unwrapped.outcome : undefined;
}

async function _executeGuardedRead(
  context: PollContext,
): Promise<GuardedReadResult> {
  const preProgress = await _checkProgress(context);
  if (preProgress !== undefined) {
    return { kind: "stop", outcome: preProgress };
  }
  const inspectStop = await _inspectBatchEligibility(context);
  if (inspectStop !== undefined) {
    return { kind: "stop", outcome: inspectStop };
  }
  const readResult = await _runWithinBudget({
    context,
    operation: ({ signal }) => {
      return context.provider.readBatch({
        batchId: context.batch.batchId,
        signal,
      });
    },
  });
  if (readResult.kind === "cancelled") {
    return { kind: "stop", outcome: { kind: "cancelled" } };
  }
  if (readResult.kind === "expired") {
    return {
      kind: "stop",
      outcome: { kind: "failed", reason: "provider_unavailable" },
    };
  }
  const postProgress = await _checkProgress(context);
  if (postProgress !== undefined) {
    return { kind: "stop", outcome: postProgress };
  }
  if (readResult.kind !== "ok") {
    return { kind: "error" };
  }
  return readResult.value === undefined
    ? { kind: "pending" }
    : { kind: "ok", value: readResult.value };
}

async function _pollStep(
  options: Readonly<{ context: PollContext; waitMs: number }>,
): Promise<GeocodeBatchPollOutcome> {
  const { context, waitMs } = options;
  const attempt = await _executeGuardedRead(context);
  if (attempt.kind === "stop") {
    return attempt.outcome;
  }
  if (attempt.kind === "pending") {
    const sleepStop = await _sleepBeforeNextPoll({ context, waitMs });
    if (sleepStop !== undefined) {
      return sleepStop;
    }
    return _pollStep({
      context,
      waitMs: Math.min(waitMs * 2, MAX_POLL_WAIT_MS),
    });
  }
  if (
    attempt.kind === "ok" &&
    isValidGeocodeBatchResults({
      results: attempt.value,
      expectedTexts: context.expectedTexts,
    })
  ) {
    return { kind: "ready", results: [...attempt.value] };
  }
  const retryDecision = await _claimReadRetryDecision(context);
  if (retryDecision !== "retry") {
    return retryDecision;
  }
  const retrySleepStop = await _sleepBeforeNextPoll({ context, waitMs });
  if (retrySleepStop !== undefined) {
    return retrySleepStop;
  }
  return _pollStep({
    context,
    waitMs: Math.min(waitMs * 2, MAX_POLL_WAIT_MS),
  });
}

/**
 * Polls one accepted geocoding batch ID under its original deadline with
 * exponential backoff, claim and progress fencing, one durable read retry, and
 * exact 1:1 result validation.
 *
 * Called by `runGeocodeLevel` after a batch submission is durably accepted.
 */
export async function pollGeocodeBatch(
  options: Readonly<PollGeocodeBatchOptions>,
): Promise<GeocodeBatchPollOutcome> {
  if (options.shutdownSignal.aborted) {
    return { kind: "cancelled" };
  }
  const deadlineMs = Date.parse(options.batch.deadlineAt);
  const expectedTexts = new Set(options.batch.texts);
  if (
    !Number.isFinite(deadlineMs) ||
    !isValidGeocodeBatchRecord({ batch: options.batch, expectedTexts })
  ) {
    return { kind: "failed", reason: "provider_unavailable" };
  }
  const initialRemainingMs = deadlineMs - options.now();
  if (!Number.isFinite(initialRemainingMs) || initialRemainingMs <= 0) {
    return { kind: "failed", reason: "provider_unavailable" };
  }
  const pollDeadlineController = new AbortController();
  const attemptSignal = AbortSignal.any([
    options.shutdownSignal,
    pollDeadlineController.signal,
  ]);
  return _pollStep({
    context: {
      ...options,
      expectedTexts,
      deadlineMs,
      pollDeadlineController,
      attemptSignal,
    },
    waitMs: INITIAL_POLL_WAIT_MS,
  });
}
