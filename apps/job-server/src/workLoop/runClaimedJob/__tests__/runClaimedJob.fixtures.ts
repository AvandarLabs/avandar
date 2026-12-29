import { createJobHandlerRegistry } from "@job-server/jobHandlers/createJobHandlerRegistry/createJobHandlerRegistry";
import { registerJobHandler } from "@job-server/jobHandlers/registerJobHandler/registerJobHandler";
import { createFakeJobStore } from "@job-server/testing/createFakeJobStore";
import { createNoopJobHandler } from "@job-server/testing/createNoopJobHandler";
import { createRecordingLogger } from "@job-server/testing/createRecordingLogger";
import { createTestClaimedJob } from "@job-server/testing/createTestClaimedJob";
import { runClaimedJob } from "@job-server/workLoop/runClaimedJob/runClaimedJob";
import {
  FINISH_RETRY_BASE_DELAY_MS,
  HANDLER_INACTIVITY_TIMEOUT_MS,
  HEARTBEAT_INTERVAL_MS,
  UNRESPONSIVE_HANDLER_GRACE_MS,
} from "@job-server/workLoop/workLoop.constants";
import { expect, vi } from "vitest";
import type { GeocodeDatasetStore } from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJob.types";
import type {
  JobHandler,
  JobHandlerOutcome,
  RegisteredJobHandler,
} from "@job-server/jobHandlers/JobHandler.types";
import type { ClaimedJob, JobStore } from "@job-server/jobStore/JobStore.types";
import type { FakeJobStore } from "@job-server/testing/createFakeJobStore";
import type {
  NoopPayload,
  NoopState,
} from "@job-server/testing/createNoopJobHandler";
import type { RecordingLogger } from "@job-server/testing/createRecordingLogger";

/** Re-exported timing constants from `workLoop.constants` for run tests. */
export {
  FINISH_RETRY_BASE_DELAY_MS,
  HEARTBEAT_INTERVAL_MS,
  HANDLER_INACTIVITY_TIMEOUT_MS as INACTIVITY_TIMEOUT_MS,
  UNRESPONSIVE_HANDLER_GRACE_MS as UNRESPONSIVE_GRACE_MS,
};
/** Default claim token matching `createTestClaimedJob`. */
export const CLAIM_ID = "55555555-5555-4555-8555-555555555555";

/** Nested checkpoint used by save-isolation tests. */
export type NestedCheckpointState = {
  cursor: { page: number };
  seenIds: string[];
};

/** Builds the default nested checkpoint for save-isolation tests. */
export function makeNestedCheckpointState(): NestedCheckpointState {
  return { cursor: { page: 1 }, seenIds: ["row-1"] };
}

function _isNestedCheckpointState(raw: unknown): raw is NestedCheckpointState {
  return (
    typeof raw === "object" &&
    raw !== null &&
    "cursor" in raw &&
    "seenIds" in raw
  );
}

/** Parses a nested checkpoint or throws when the shape is missing. */
export function parseNestedCheckpointState(
  raw: unknown,
): NestedCheckpointState {
  if (!_isNestedCheckpointState(raw)) {
    throw new Error("expected nested checkpoint state");
  }
  return raw;
}

type CreateRunClaimedJobHarnessOptions = {
  claimedJob?: ClaimedJob;
  handler?: RegisteredJobHandler;
  handlerRun?: JobHandler<NoopPayload, NoopState>["run"];
  hasHandler?: boolean;
  bindGeocodeRun?: JobStore["bindGeocodeRun"];
  inactivityTimeoutMs?: number;
  unresponsiveGraceMs?: number;
  finishRetryDelayMs?: number;
};

/** Builds a wired `runClaimedJob` test harness with fake collaborators. */
export function createRunClaimedJobHarness(
  options: Readonly<CreateRunClaimedJobHarnessOptions> = {},
): {
  jobStore: FakeJobStore;
  logger: RecordingLogger;
  shutdownController: AbortController;
  run: () => Promise<void>;
} {
  const jobStore = createFakeJobStore([], {
    bindGeocodeRun: options.bindGeocodeRun,
  });
  const logger = createRecordingLogger();
  const shutdownController = new AbortController();
  const handlers =
    options.hasHandler === false
      ? []
      : [
          options.handler ??
            registerJobHandler(createNoopJobHandler(options.handlerRun)),
        ];
  const run = async () => {
    await runClaimedJob({
      claimedJob: options.claimedJob ?? createTestClaimedJob(),
      handlerRegistry: createJobHandlerRegistry(handlers),
      jobStore,
      logger,
      shutdownSignal: shutdownController.signal,
      heartbeatIntervalMs: HEARTBEAT_INTERVAL_MS,
      inactivityTimeoutMs: options.inactivityTimeoutMs,
      unresponsiveGraceMs: options.unresponsiveGraceMs,
      finishRetryDelayMs: options.finishRetryDelayMs,
    });
  };
  return { jobStore, logger, shutdownController, run };
}

/** Builds a stub `GeocodeDatasetStore` with optional method overrides. */
export function createStubGeocodeDatasetStore(
  overrides: Readonly<Partial<GeocodeDatasetStore>> = {},
): GeocodeDatasetStore {
  return {
    inspect: async () => {
      return { kind: "ok", covered: [], submissions: [], lookupCount: 0 };
    },
    reserve: async () => {
      return { kind: "refresh" };
    },
    authorize: async () => {
      return { kind: "refresh" };
    },
    settle: async () => {
      return { kind: "refused" };
    },
    claimReadRetry: async () => {
      return { kind: "exhausted" };
    },
    upsertProviderResults: async () => {
      return { kind: "ok", written: 0 };
    },
    ...overrides,
  };
}

/** Registers a test handler backed by `NestedCheckpointState`. */
export function createNestedCheckpointHandler(
  options: Readonly<{
    parseState?: (raw: unknown) => NestedCheckpointState;
    onRun: (
      context: Parameters<JobHandler<unknown, NestedCheckpointState>["run"]>[0],
    ) => Promise<void> | void;
  }>,
): RegisteredJobHandler {
  return registerJobHandler<unknown, NestedCheckpointState>({
    jobType: "geocode_dataset",
    parsePayload: (raw) => {
      return raw;
    },
    parseState: options.parseState ?? parseNestedCheckpointState,
    run: async (context) => {
      await options.onRun(context);
      await waitForAbort(context.shutdownSignal);
      context.shutdownSignal.throwIfAborted();
      return { status: "succeeded", result: {} };
    },
  });
}

/** Resolves when `signal` aborts. */
export function waitForAbort(signal: AbortSignal): Promise<void> {
  if (signal.aborted) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const onAbort = () => {
      resolve();
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

/** Runs the harness, advances fake timers by `delayMs`, then aborts. */
export async function runAndAbort(
  options: Readonly<{
    run: () => Promise<void>;
    shutdownController: AbortController;
    delayMs?: number;
  }>,
): Promise<void> {
  const running = options.run();
  await vi.advanceTimersByTimeAsync(options.delayMs ?? 0);
  options.shutdownController.abort();
  await running;
}

/** Builds a handler that waits for `gate` before succeeding. */
export function waitForGate(
  gate: Promise<void>,
): JobHandler<NoopPayload, NoopState>["run"] {
  return async () => {
    await gate;
    return { status: "succeeded", result: {} };
  };
}

/** Handler helper that throws an error containing a synthetic address. */
export async function throwLookupError(): Promise<JobHandlerOutcome> {
  throw new Error("Lookup failed for 350 Fifth Avenue");
}

/** Matcher for a recorded `jobStore.finish` call under `CLAIM_ID`. */
export function expectFinishedRecord(
  outcome: JobHandlerOutcome,
): Record<string, unknown> {
  return { jobId: expect.any(String), claimId: CLAIM_ID, outcome };
}

/** Matcher for a recorded `jobStore.release` or `saveState` call. */
export function expectStateRecord(
  state: unknown = {},
): Record<string, unknown> {
  return { jobId: expect.any(String), claimId: CLAIM_ID, state };
}

/** Matcher for a safe error log entry at the given level. */
export function expectErrorLogEntry(level: "error" | "warn"): unknown {
  return expect.objectContaining({
    level,
    details: expect.objectContaining({ errorName: "Error" }),
  });
}

/** Instruments `jobStore.heartbeat` to verify non-overlapping calls. */
export function trackSerializedHeartbeats(
  options: Readonly<{
    jobStore: FakeJobStore;
    blockCallIndex: number;
    gate: Promise<void>;
  }>,
): { maxActive: number; writes: string[] } {
  let active = 0;
  let calls = 0;
  const writes: string[] = [];
  const probe = { maxActive: 0, writes };
  options.jobStore.heartbeat = async (params) => {
    calls += 1;
    active += 1;
    probe.maxActive = Math.max(probe.maxActive, active);
    try {
      await (calls === options.blockCallIndex
        ? options.gate
        : Promise.resolve());
      probe.writes.push(`${params.progressCurrent}/${params.progressTotal}`);
      return true;
    } finally {
      active -= 1;
    }
  };
  return probe;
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
