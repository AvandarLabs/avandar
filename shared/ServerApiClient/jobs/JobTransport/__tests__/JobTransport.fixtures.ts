/*
 * Shared synthetic session and platform fixtures for `JobTransport` unit tests.
 */

import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession.ts";
import { JobTransport } from "$/ServerApiClient/jobs/JobTransport/JobTransport.ts";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob.ts";
import type {
  BackgroundJobExecuteRequest,
  BackgroundJobSessionRequest,
  DesktopSession,
  JobReply,
} from "$/platform/ipc/contracts/BackgroundJobContracts.ts";
import type { JobTicket } from "$/ServerApiClient/jobs/JobSession/JobSession.ts";
import type { Session } from "@supabase/supabase-js";
import type { vi } from "vitest";

/** Synthetic valid UUID for user A. */
export const USER_A_ID = "11111111-1111-4111-8111-111111111111";

/** Synthetic valid UUID for user B. */
export const USER_B_ID = "22222222-2222-4222-8222-222222222222";

/** Synthetic valid UUID for job 1. */
export const JOB_1_ID = "33333333-3333-4333-8333-333333333333";

const WORKSPACE_1_ID = "55555555-5555-4555-8555-555555555555";
const DATASET_1_ID = "66666666-6666-4666-8666-666666666666";

/** Builds a valid projected `background_jobs` row for web transport tests. */
export function makeFakeJobRow(
  id: string = JOB_1_ID,
): BackgroundJob.T<"DBRead"> {
  return {
    attempt_count: 1,
    created_at: "2026-12-20T10:00:00.000000+00:00",
    created_by: USER_A_ID,
    dataset_id: DATASET_1_ID,
    error_code: null,
    finished_at: null,
    heartbeat_at: null,
    id,
    job_type: "geocode_dataset" as const,
    progress_current: 1,
    progress_total: 5,
    result: null,
    started_at: "2026-12-20T10:00:01.000000+00:00",
    status: "running" as const,
    updated_at: "2026-12-20T10:00:02.000000+00:00",
    workspace_id: WORKSPACE_1_ID,
  };
}

function _yes(): boolean {
  return true;
}

function _no(): boolean {
  return false;
}

async function _webPlatform(): Promise<"web"> {
  return "web";
}

async function _desktopPlatform(): Promise<"desktop"> {
  return "desktop";
}

/** Creates a manually resolvable deferred promise for race tests. */
export function makeDeferred<T = void>(): {
  promise: Promise<T>;
  resolve: (value: T) => void;
} {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

/** Builds a synthetic valid Supabase `Session` for `userId` and `token`. */
export function makeFakeSession(userId: string, token: string): Session {
  return {
    access_token: token,
    refresh_token: `refresh-${token}`,
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    token_type: "bearer",
    user: {
      id: userId,
      app_metadata: {},
      user_metadata: {},
      aud: "",
      created_at: "",
    },
  };
}

/** Reads the active ready `JobSession` ticket or throws if not ready. */
export function readReadyTicket(): JobTicket {
  const snap = JobSession.getSnapshot();
  if (snap.state !== "ready" || snap.scope === undefined) {
    throw new Error("Expected ready JobSession ticket");
  }
  return Object.freeze({ scope: snap.scope, revision: snap.revision });
}

/** Configures `JobTransport` for deterministic web HTTP tests. */
export function configureWebTransport(
  fetchImpl: typeof fetch,
  waitForPlatform: () => Promise<"web" | "desktop"> = _webPlatform,
  overrides?: Readonly<{
    isOnline?: () => boolean;
    isDesktopHost?: () => boolean;
  }>,
): void {
  JobTransport.__configureForTests({
    isOnline: overrides?.isOnline ?? _yes,
    waitForPlatform,
    isDesktopHost: overrides?.isDesktopHost ?? _no,
    getSupabaseUrl: () => {
      return "https://api.example.test";
    },
    getSupabaseAnonKey: () => {
      return "test-anon-key";
    },
    fetchImpl,
  });
}

/** Initializes a ready web `JobSession` + `JobTransport` for `userId`. */
export async function initWebSession(options: {
  sessionRef: { current: Session | null };
  getSessionMock: ReturnType<typeof vi.fn>;
  fetchImpl: typeof fetch;
  userId?: string;
}): Promise<JobTicket> {
  const userId = options.userId ?? USER_A_ID;
  options.sessionRef.current = makeFakeSession(userId, "test-old");
  options.getSessionMock.mockImplementation(async () => {
    return { data: { session: options.sessionRef.current }, error: null };
  });
  JobSession.__configureForTests({
    isOnline: _yes,
    waitForPlatform: _webPlatform,
    isDesktopHost: _no,
  });
  configureWebTransport(options.fetchImpl);
  JobSession.observe("SIGNED_IN", userId);
  await JobSession.recheck();
  return readReadyTicket();
}

/** Configures `JobSession` and `JobTransport` for deterministic desktop IPC. */
export function configureDesktopTransport(options: {
  isBridgeAvailable: () => boolean;
  isOnline?: () => boolean;
  callDesktopSession?: (
    request: Readonly<BackgroundJobSessionRequest>,
    signal?: AbortSignal,
  ) => Promise<DesktopSession>;
  callIpcExecute: (
    request: Readonly<BackgroundJobExecuteRequest>,
    signal?: AbortSignal,
  ) => Promise<JobReply>;
}): void {
  const onlineFn = options.isOnline ?? _yes;
  const callDesktopSession =
    options.callDesktopSession ??
    (async () => {
      return {
        kind: "session" as const,
        owner: { userId: USER_A_ID, generation: 1 },
        mode: "online" as const,
        expiresAt: Date.now() + 60_000,
      };
    });
  JobSession.__configureForTests({
    isOnline: _yes,
    isDesktopHost: _yes,
    waitForPlatform: _desktopPlatform,
    callDesktopSession,
  });
  JobTransport.__configureForTests({
    isOnline: onlineFn,
    isDesktop: _yes,
    isDesktopHost: _yes,
    isIpcBridgeAvailable: options.isBridgeAvailable,
    waitForPlatform: _desktopPlatform,
    callIpcExecute: options.callIpcExecute,
  });
}
