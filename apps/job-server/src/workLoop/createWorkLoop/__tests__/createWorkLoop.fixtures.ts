import { createJobHandlerRegistry } from "@job-server/jobHandlers/createJobHandlerRegistry/createJobHandlerRegistry";
import { registerJobHandler } from "@job-server/jobHandlers/registerJobHandler/registerJobHandler";
import { createFakeJobStore } from "@job-server/testing/createFakeJobStore";
import { createNoopJobHandler } from "@job-server/testing/createNoopJobHandler";
import { createRecordingLogger } from "@job-server/testing/createRecordingLogger";
import { createTestClaimedJob } from "@job-server/testing/createTestClaimedJob";
import { createWorkLoop } from "@job-server/workLoop/createWorkLoop/createWorkLoop";
import { expect } from "vitest";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type {
  JobHandler,
  RegisteredJobHandler,
} from "@job-server/jobHandlers/JobHandler.types";
import type {
  ClaimedJob,
  ClaimNextResult,
  UnparseableClaimErrorCode,
} from "@job-server/jobStore/JobStore.types";
import type {
  FakeJobStore,
  FakeJobStoreQueueEntry,
} from "@job-server/testing/createFakeJobStore";
import type {
  NoopPayload,
  NoopState,
} from "@job-server/testing/createNoopJobHandler";
import type { RecordingLogger } from "@job-server/testing/createRecordingLogger";
import type { WorkLoop } from "@job-server/workLoop/createWorkLoop/createWorkLoop";

/** Idle poll interval used by `createWorkLoop` tests. */
export const IDLE_POLL_INTERVAL_MS = 30_000;
/** First synthetic job ID for `createWorkLoop` tests. */
export const JOB_ID_1 =
  "00000000-0000-4000-8000-000000000001" as BackgroundJob.Id;
/** Second synthetic job ID for `createWorkLoop` tests. */
export const JOB_ID_2 =
  "00000000-0000-4000-8000-000000000002" as BackgroundJob.Id;
/** Third synthetic job ID for `createWorkLoop` tests. */
export const JOB_ID_3 =
  "00000000-0000-4000-8000-000000000003" as BackgroundJob.Id;
/** Default claim token matching `createTestClaimedJob`. */
export const CLAIM_ID = "55555555-5555-4555-8555-555555555555";
/** Distinct claim token for unparseable claim tests. */
export const UNPARSEABLE_CLAIM_ID = "66666666-6666-4666-8666-666666666666";

/** Builds a test claimed job with the given ID. */
export function makeTestJob(jobId: BackgroundJob.Id): ClaimedJob {
  return createTestClaimedJob({ job: { id: jobId } });
}

/** Builds an unparseable claim result for recovery tests. */
export function makeUnparseableClaim(
  errorCode: UnparseableClaimErrorCode,
): ClaimNextResult {
  return {
    kind: "unparseable",
    jobId: JOB_ID_1,
    claimId: UNPARSEABLE_CLAIM_ID,
    errorCode,
  };
}

/** Extracts finished job IDs from a `FakeJobStore`. */
export function getFinishedJobIdsFromStore(
  jobStore: Readonly<FakeJobStore>,
): BackgroundJob.Id[] {
  return jobStore.finishedJobs.map((finishedJob) => {
    return finishedJob.jobId;
  });
}

/** Builds an error carrying a synthetic address message and error code. */
export function makeCodedTestError(code: string): Error {
  return Object.assign(new Error(`Failed for 350 Fifth Avenue (${code})`), {
    code,
  });
}

/** Wraps a callback so its first invocation throws a coded error. */
export function wrapThrowOnce<TArgs extends readonly unknown[], TResult>(
  options: Readonly<{ code: string; next: (...args: TArgs) => TResult }>,
): (...args: TArgs) => TResult {
  let hasThrown = false;
  return (...args) => {
    if (!hasThrown) {
      hasThrown = true;
      throw makeCodedTestError(options.code);
    }
    return options.next(...args);
  };
}

/** Asserts that `logger` recorded the coded error without leaking its text. */
export function expectSafeErrorLog(
  options: Readonly<{ logger: RecordingLogger; code: string; jobId?: string }>,
): void {
  expect(JSON.stringify(options.logger.entries)).not.toContain("Fifth Avenue");
  expect(options.logger.entries).toContainEqual(
    expect.objectContaining({
      level: "error",
      details: expect.objectContaining({
        errorName: "Error",
        errorCode: options.code,
        ...(options.jobId === undefined ? {} : { jobId: options.jobId }),
      }),
    }),
  );
}

/** Builds a handler that saves state and waits for shutdown abort. */
export function makeAbortableRun(
  afterAbort?: Promise<void>,
): JobHandler<NoopPayload, NoopState>["run"] {
  return async (context) => {
    await context.saveState({ completedSteps: 1 });
    await new Promise<void>((resolve) => {
      const onAbort = () => {
        resolve();
      };
      context.shutdownSignal.addEventListener("abort", onAbort, { once: true });
    });
    await afterAbort;
    context.shutdownSignal.throwIfAborted();
    return { status: "succeeded", result: {} };
  };
}

type WorkLoopHarnessOptions = Readonly<{
  activeLoops: WorkLoop[];
  claimedJobs?: readonly FakeJobStoreQueueEntry[];
  handler?: RegisteredJobHandler;
  handlerRun?: JobHandler<NoopPayload, NoopState>["run"];
  claimTimeoutMs?: number;
  onBusy?: () => void;
  onIdle?: (workLoop: WorkLoop) => void;
}>;

/** Creates a wired `createWorkLoop` test harness and registers cleanup. */
export function createWorkLoopHarness(options: WorkLoopHarnessOptions): {
  jobStore: FakeJobStore;
  logger: RecordingLogger;
  events: string[];
  workLoop: WorkLoop;
} {
  const jobStore = createFakeJobStore(options.claimedJobs ?? []);
  const logger = createRecordingLogger();
  const events: string[] = [];
  const handler =
    options.handler ??
    registerJobHandler(createNoopJobHandler(options.handlerRun));
  const workLoop = createWorkLoop({
    jobStore,
    handlerRegistry: createJobHandlerRegistry([handler]),
    logger,
    onBusy: () => {
      events.push("busy");
      options.onBusy?.();
    },
    onIdle: () => {
      events.push("idle");
      options.onIdle?.(workLoop);
    },
    claimTimeoutMs: options.claimTimeoutMs,
    idlePollIntervalMs: IDLE_POLL_INTERVAL_MS,
  });
  options.activeLoops.push(workLoop);
  return { jobStore, logger, events, workLoop };
}
