/*
 * Shared synthetic constants, session setup, and assertion helpers for
 * `BackgroundJobClient` unit test suites.
 */

import { expect, vi } from "vitest";
import { JobTransport } from "$/ServerApiClient";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { createStartGeocodeDatasetOpForTest } from "$/test-utils/createStartGeocodeDatasetOpForTest";
import {
  BackgroundJobClient,
  forJobSession,
} from "@/clients/jobs/BackgroundJobClient/BackgroundJobClient";
import { BackgroundJobClientError } from "@/clients/jobs/BackgroundJobClient/BackgroundJobClientError";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobReply } from "$/platform/ipc/contracts/BackgroundJobContracts";
import type { JobTicket } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type { JobTransportDeps } from "$/ServerApiClient/jobs/JobTransport/JobTransport";
import type { StartGeocodeDatasetOptions } from "@/clients/jobs/BackgroundJobClient/BackgroundJobClient";
import type { Session } from "@supabase/supabase-js";

/** Synthetic valid user UUID for the signed-in test session. */
export const USER_A_ID = "11111111-1111-4111-8111-111111111111";

/** Synthetic valid user UUID for a distinct workspace member. */
export const USER_B_ID = "55555555-5555-4555-8555-555555555555";

/** Primary synthetic job ID used across read and cancel tests. */
export const JOB_1_ID =
  "33333333-3333-4333-8333-333333333333" as BackgroundJob.Id;

/** Secondary synthetic job ID used in multi-page unfinished list tests. */
export const JOB_2_ID =
  "66666666-6666-4666-8666-666666666666" as BackgroundJob.Id;

/** Synthetic job ID that resolves to an empty 200 read. */
export const MISSING_JOB_ID =
  "77777777-7777-4777-8777-777777777777" as BackgroundJob.Id;

/** Sentinel text that must never leak into errors, keys, or console output. */
export const PRIVATE_SENTINEL = "synthetic-private-job-secret-8472";

/** Every client operation name for parameterized fencing tests. */
export const BACKGROUND_JOB_OPS = [
  "getById",
  "getUnfinishedForCurrentUser",
  "cancel",
  "wake",
  "startGeocodeDataset",
] as const;

/** Union of the `BackgroundJobClient` operation names. */
export type BackgroundJobOpName = (typeof BACKGROUND_JOB_OPS)[number];

const FUTURE_EXPIRES_MS = 9_999_999_999_000;
const WEB_READ = {
  kind: "session" as const,
  userId: USER_A_ID,
  expiresAt: FUTURE_EXPIRES_MS,
};
const DESK_SESSION = {
  kind: "session" as const,
  owner: { userId: USER_A_ID, generation: 2 },
  mode: "online" as const,
  expiresAt: FUTURE_EXPIRES_MS,
};
/** Synthetic web session of user A that is valid for job requests. */
export const WEB_SESSION: Session = {
  access_token: "tok-a",
  refresh_token: "ref-a",
  expires_in: 3600,
  expires_at: 9_999_999_999,
  token_type: "bearer",
  user: {
    id: USER_A_ID,
    app_metadata: {},
    user_metadata: {},
    aud: "",
    created_at: "",
  },
};

function _buildSharedPlatformDeps(
  options: Readonly<{ isDesktop: boolean; isOnline?: () => boolean }>,
) {
  const alwaysTrue = vi.fn().mockReturnValue(true);
  const desktopFlag = vi.fn().mockReturnValue(options.isDesktop);
  return {
    isOnline: options.isOnline ?? alwaysTrue,
    isDesktop: desktopFlag,
    isDesktopHost: desktopFlag,
    isIpcBridgeAvailable: alwaysTrue,
    waitForPlatform: vi
      .fn()
      .mockResolvedValue(options.isDesktop ? "desktop" : "web"),
  };
}

/** Resets `JobSession` and `JobTransport` singleton test state. */
export function resetJobTestState(): void {
  JobSession.__resetForTests();
  JobTransport.__resetForTests();
}

/**
 * Configures `JobTransport` with complete deterministic test doubles so
 * partial overrides never revert omitted fields to live production defaults.
 */
export function configureJobTestTransport(
  overrides: Readonly<Partial<JobTransportDeps>> = {},
): void {
  const isDesktop = overrides.callIpcExecute !== undefined;
  const shared = _buildSharedPlatformDeps({
    isDesktop,
    isOnline: overrides.isOnline,
  });
  const webAuth = { data: { session: WEB_SESSION }, error: null };
  JobTransport.__configureForTests({
    ...shared,
    getWebSession: vi.fn().mockResolvedValue(webAuth),
    refreshForJobs: vi.fn().mockResolvedValue(undefined),
    getSupabaseUrl: vi.fn().mockReturnValue("https://api.example.test"),
    getSupabaseAnonKey: vi.fn().mockReturnValue("test-anon-key"),
    fetchImpl: vi.fn<typeof fetch>(),
    ...overrides,
  });
}

/** Creates a manually resolvable deferred promise for race tests. */
export function makeDeferred<T>(): {
  promise: Promise<T>;
  resolve: (value: T) => void;
} {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

/** Reads the active ready `JobSession` ticket or throws when not ready. */
export function readReadyTicket(): JobTicket {
  const snap = JobSession.getSnapshot();
  if (snap.state !== "ready" || snap.scope === undefined) {
    throw new Error("Expected ready JobSession");
  }
  return Object.freeze({ scope: snap.scope, revision: snap.revision });
}

/** Captures the rejection value of a promise for direct assertions. */
export function catchRejection(promise: Promise<unknown>): Promise<unknown> {
  return promise.catch((caught: unknown) => {
    return caught;
  });
}

/**
 * Asserts a promise rejects with `BackgroundJobClientError` free of
 * `PRIVATE_SENTINEL` and returns its domain error kind.
 */
export async function expectClientErrorKind(
  promise: Promise<unknown>,
): Promise<string> {
  const caught = await catchRejection(promise);
  expect(caught).toBeInstanceOf(BackgroundJobClientError);
  expect(String(caught)).not.toContain(PRIVATE_SENTINEL);
  return (caught as BackgroundJobClientError).kind;
}

/** Builds valid options for starting to find a dataset's locations. */
export function makeStartOptions(
  overrides: Readonly<Partial<StartGeocodeDatasetOptions>> = {},
): StartGeocodeDatasetOptions {
  const { chains, expectedBinding } = createStartGeocodeDatasetOpForTest();
  return {
    datasetId: expectedBinding.datasetId,
    chains,
    expectedBinding,
    ...overrides,
  };
}

/** Invokes one named operation on `BackgroundJobClient` or `forJobSession`. */
export function runBackgroundJobOp(
  options: Readonly<{
    op: BackgroundJobOpName;
    ticket?: Readonly<JobTicket>;
    signal?: AbortSignal;
  }>,
): Promise<unknown> {
  const api =
    options.ticket === undefined
      ? BackgroundJobClient
      : forJobSession(options.ticket, options.signal);
  if (options.op === "getById") {
    return api.getById({ jobId: JOB_1_ID });
  }
  if (options.op === "getUnfinishedForCurrentUser") {
    return api.getUnfinishedForCurrentUser();
  }
  if (options.op === "cancel") {
    return api.cancel({ jobId: JOB_1_ID });
  }
  if (options.op === "startGeocodeDataset") {
    return api.startGeocodeDataset(makeStartOptions());
  }
  return api.wake();
}

/** Configures a ready web or desktop `JobSession` and `JobTransport`. */
export async function initJobTestSession(
  options: Readonly<{
    fetchImpl?: typeof fetch;
    callIpcExecute?: () => Promise<JobReply>;
    isOnline?: () => boolean;
    mainGeneration?: number;
  }> = {},
): Promise<JobTicket> {
  const isDesktop = options.callIpcExecute !== undefined;
  const shared = _buildSharedPlatformDeps({
    isDesktop,
    isOnline: options.isOnline,
  });
  const webRead = vi.fn().mockResolvedValue(WEB_READ);
  const deskSession =
    options.mainGeneration === undefined
      ? DESK_SESSION
      : {
          ...DESK_SESSION,
          owner: { userId: USER_A_ID, generation: options.mainGeneration },
        };
  JobSession.__configureForTests({
    ...shared,
    readWebSession: webRead,
    refreshWebSession: webRead,
    callDesktopSession: vi.fn().mockResolvedValue(deskSession),
  });
  configureJobTestTransport({
    ...(options.isOnline === undefined ? {} : { isOnline: options.isOnline }),
    ...(options.fetchImpl === undefined
      ? {}
      : { fetchImpl: options.fetchImpl }),
    ...(options.callIpcExecute === undefined
      ? {}
      : { callIpcExecute: options.callIpcExecute }),
  });
  JobSession.observe("SIGNED_IN", USER_A_ID);
  await JobSession.recheck();
  return readReadyTicket();
}
