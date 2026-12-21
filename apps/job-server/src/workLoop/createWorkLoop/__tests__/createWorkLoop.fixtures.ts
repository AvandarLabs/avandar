import { prop } from "@avandar/utils";
import { createJobHandlerRegistry } from "@job-server/jobHandlers/createJobHandlerRegistry/createJobHandlerRegistry";
import { registerJobHandler } from "@job-server/jobHandlers/registerJobHandler/registerJobHandler";
import { createFakeJobStore } from "@job-server/testing/createFakeJobStore";
import { createNoopJobHandler } from "@job-server/testing/createNoopJobHandler";
import { createRecordingLogger } from "@job-server/testing/createRecordingLogger";
import { createTestClaimedJob } from "@job-server/testing/createTestClaimedJob";
import { createWorkLoop } from "@job-server/workLoop/createWorkLoop/createWorkLoop";
import { expect, vi } from "vitest";
import { uuid } from "$/lib/uuid";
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
import type { Mock, MockInstance } from "vitest";

/** Idle poll interval used by `createWorkLoop` tests. */
export const IDLE_POLL_INTERVAL_MS = 30_000;
/** First synthetic job ID for `createWorkLoop` tests. */
export const JOB_ID_1 = uuid<"BackgroundJob">(
  "00000000-0000-4000-8000-000000000001",
);
/** Second synthetic job ID for `createWorkLoop` tests. */
export const JOB_ID_2 = uuid<"BackgroundJob">(
  "00000000-0000-4000-8000-000000000002",
);
/** Third synthetic job ID for `createWorkLoop` tests. */
export const JOB_ID_3 = uuid<"BackgroundJob">(
  "00000000-0000-4000-8000-000000000003",
);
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
  return jobStore.finishedJobs.map(prop("jobId"));
}

/** Builds an error carrying a synthetic address message and error code. */
export function makeCodedTestError(code: string): Error {
  return Object.assign(new Error(`Failed for 350 Fifth Avenue (${code})`), {
    code,
  });
}

/** Wraps a callback so its first invocation throws a coded error. */
export function wrapThrowOnce<TArgs extends readonly unknown[], TResult>(
  options: Readonly<{
    code: string;
    originalCallback: (...args: TArgs) => TResult;
  }>,
): (...args: TArgs) => TResult {
  let hasThrown = false;
  return (...args) => {
    if (!hasThrown) {
      hasThrown = true;
      throw makeCodedTestError(options.code);
    }
    return options.originalCallback(...args);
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

/** Captures unhandled rejections occurring while `run` executes. */
export async function collectUnhandledRejections(
  run: () => Promise<void>,
): Promise<unknown[]> {
  const rejections: unknown[] = [];
  const onUnhandled = (reason: unknown) => {
    rejections.push(reason);
  };
  process.on("unhandledRejection", onUnhandled);
  try {
    await run();
    await Promise.resolve();
  } finally {
    process.off("unhandledRejection", onUnhandled);
  }
  return rejections;
}

/** Asserts shutdown released the claimed job without prepare or run. */
export function expectShutdownReleasedClaimWithoutRunning(
  options: Readonly<{
    prepareSpy: MockInstance;
    handlerRun: Mock;
    jobStore: FakeJobStore;
    isShutdownSettled: boolean;
  }>,
): void {
  expect(options.prepareSpy).not.toHaveBeenCalled();
  expect(options.handlerRun).not.toHaveBeenCalled();
  expect(options.jobStore.releasedJobs).toEqual([
    { jobId: JOB_ID_1, claimId: CLAIM_ID, state: { completedSteps: 2 } },
  ]);
  expect(options.isShutdownSettled).toBe(false);
}

/** Holds claimNext and release until the shutdown test opens those gates. */
export function installShutdownClaimAndReleaseGates(
  options: Readonly<{
    jobStore: FakeJobStore;
    claimGate: PromiseWithResolvers<ClaimNextResult | undefined>;
    releaseGate: PromiseWithResolvers<void>;
    claimObservation: { signal: AbortSignal | undefined; calls: number };
  }>,
): void {
  options.jobStore.claimNext = (signal) => {
    options.claimObservation.calls += 1;
    options.claimObservation.signal = signal;
    return new Promise((resolve, reject) => {
      signal?.addEventListener(
        "abort",
        () => {
          reject(Object.assign(new Error("Aborted"), { code: "aborted" }));
        },
        { once: true },
      );
      void options.claimGate.promise.then(resolve, reject);
    });
  };
  const recordRelease = options.jobStore.release;
  options.jobStore.release = async (params) => {
    await recordRelease(params);
    await options.releaseGate.promise;
  };
}

type CreateShutdownClaimHarnessResult = {
  claimGate: PromiseWithResolvers<ClaimNextResult | undefined>;
  releaseGate: PromiseWithResolvers<void>;
  handlerRun: Mock;
  prepareSpy: MockInstance;
  claimObservation: { signal: AbortSignal | undefined; calls: number };
  jobStore: FakeJobStore;
  workLoop: WorkLoop;
};

/** Builds a shutdown harness whose claim and release stay gated. */
export function createShutdownClaimHarness(
  activeLoops: WorkLoop[],
): CreateShutdownClaimHarnessResult {
  const claimGate = Promise.withResolvers<ClaimNextResult | undefined>();
  const releaseGate = Promise.withResolvers<void>();
  const handlerRun = vi.fn(async () => {
    return { status: "succeeded" as const, result: {} };
  });
  const registered = registerJobHandler(createNoopJobHandler(handlerRun));
  const prepareSpy = vi.spyOn(registered, "prepare");
  const claimObservation: CreateShutdownClaimHarnessResult["claimObservation"] =
    {
      signal: undefined,
      calls: 0,
    };
  const { jobStore, workLoop } = createWorkLoopHarness({
    activeLoops,
    handler: registered,
  });
  installShutdownClaimAndReleaseGates({
    jobStore,
    claimGate,
    releaseGate,
    claimObservation,
  });
  return {
    claimGate,
    releaseGate,
    handlerRun,
    prepareSpy,
    claimObservation,
    jobStore,
    workLoop,
  };
}
