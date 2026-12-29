import { createJobServerRuntime } from "@job-server/createJobServerRuntime/createJobServerRuntime";
import { createJobHandlerRegistry } from "@job-server/jobHandlers/createJobHandlerRegistry/createJobHandlerRegistry";
import { registerJobHandler } from "@job-server/jobHandlers/registerJobHandler/registerJobHandler";
import { createFakeJobStore } from "@job-server/testing/createFakeJobStore";
import { createNoopJobHandler } from "@job-server/testing/createNoopJobHandler";
import { createTestClaimedJob } from "@job-server/testing/createTestClaimedJob";
import { uuid } from "$/lib/uuid";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobServerRuntime } from "@job-server/createJobServerRuntime/createJobServerRuntime";
import type { JobHandler } from "@job-server/jobHandlers/JobHandler.types";
import type {
  FakeJobStore,
  FakeJobStoreQueueEntry,
} from "@job-server/testing/createFakeJobStore";
import type {
  NoopPayload,
  NoopState,
} from "@job-server/testing/createNoopJobHandler";
import type { LightMyRequestResponse } from "fastify";

/** Shared secret used by `createJobServerRuntime` tests. */
export const SECRET = "example-shared-secret-0001";
/** Idle exit delay used by `createJobServerRuntime` tests. */
export const IDLE_EXIT_MS = 120_000;
/** First synthetic job ID for `createJobServerRuntime` tests. */
export const JOB_ID_1 = uuid<"BackgroundJob">(
  "00000000-0000-4000-8000-000000000001",
);
/** Second synthetic job ID for `createJobServerRuntime` tests. */
export const JOB_ID_2 = uuid<"BackgroundJob">(
  "00000000-0000-4000-8000-000000000002",
);

type CreateHarnessOptions = {
  activeRuntimes: JobServerRuntime[];
  claimedJobs?: readonly FakeJobStoreQueueEntry[];
  handlerRun?: JobHandler<NoopPayload, NoopState>["run"];
  idleExitMs?: number;
  forcedExitMs?: number;
};

/** Builds a test claimed job with the given ID. */
export function makeJob(jobId: BackgroundJob.Id): FakeJobStoreQueueEntry {
  return createTestClaimedJob({ job: { id: jobId } });
}

/**
 * Builds a `createJobServerRuntime` harness with a fake job store, captured
 * exit codes, and a POST /wake helper. Used by the split runtime suites.
 */
export function createHarness(options: Readonly<CreateHarnessOptions>): {
  jobStore: FakeJobStore;
  exitCodes: number[];
  runtime: JobServerRuntime;
  postWake: () => Promise<LightMyRequestResponse>;
} {
  const jobStore = createFakeJobStore(options.claimedJobs ?? []);
  const exitCodes: number[] = [];
  const runtime = createJobServerRuntime({
    jobServerSecret: SECRET,
    idleExitMs: options.idleExitMs ?? IDLE_EXIT_MS,
    forcedExitMs: options.forcedExitMs,
    isLoggingEnabled: false,
    jobStore,
    createHandlerRegistry: () => {
      return createJobHandlerRegistry([
        registerJobHandler(createNoopJobHandler(options.handlerRun)),
      ]);
    },
    onExit: (code) => {
      exitCodes.push(code);
    },
  });
  options.activeRuntimes.push(runtime);
  const postWake = () => {
    return runtime.app.inject({
      method: "POST",
      url: "/wake",
      headers: { authorization: `Bearer ${SECRET}` },
    });
  };
  return { jobStore, exitCodes, runtime, postWake };
}

/** Collects unhandled rejections raised while `run` executes. */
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
