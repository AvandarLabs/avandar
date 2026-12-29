/*
 * Shared synthetic UUIDs, row factories, and hostile-response helpers for
 * JobHttp unit test suites.
 */

import { vi } from "vitest";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob.ts";
import type { JobHttpSendOptions } from "$/ServerApiClient/jobs/JobHttp/JobHttp.ts";

/** Synthetic valid user UUID for the active job owner. */
export const USER_A_ID = "11111111-1111-4111-8111-111111111111";

/** Synthetic valid user UUID for a distinct user in ownership tests. */
export const USER_B_ID = "22222222-2222-4222-8222-222222222222";

/** Synthetic valid job UUID for primary read and cancel tests. */
export const JOB_1_ID = "33333333-3333-4333-8333-333333333333";

/** Synthetic valid job UUID for secondary pagination tests. */
export const JOB_2_ID = "44444444-4444-4444-8444-444444444444";

/** Synthetic valid job UUID for third pagination tests. */
export const JOB_3_ID = "55555555-5555-4555-8555-555555555555";

/** Synthetic valid workspace UUID. */
export const WORKSPACE_A_ID = "66666666-6666-4666-8666-666666666666";

/**
 * Synthetic valid second workspace UUID for cross-workspace unfinished reads.
 */
export const WORKSPACE_B_ID = "77777777-7777-4777-8777-777777777777";

/** Synthetic valid dataset UUID. */
export const DATASET_1_ID = "88888888-8888-4888-8888-888888888888";

/** Synthetic private value that must never appear in replies or logs. */
export const PRIVATE_SENTINEL = "synthetic-private-job-secret-9421";

/** Exact comma-separated column projection expected on background_jobs GETs. */
export const EXPECTED_SELECT_COLUMNS =
  "attempt_count,created_at,created_by,dataset_id,error_code,finished_at," +
  "heartbeat_at,id,job_type,progress_current,progress_total,result," +
  "started_at,status,updated_at,workspace_id";

/** Builds a valid projected `background_jobs` DB row with overrides. */
export function makeJobDbRow(
  overrides: Readonly<Partial<BackgroundJob.T<"DBRead">>> = {},
): BackgroundJob.T<"DBRead"> {
  return {
    attempt_count: 1,
    created_at: "2026-12-20T10:00:00.000000+00:00",
    created_by: USER_A_ID,
    dataset_id: DATASET_1_ID,
    error_code: null,
    finished_at: null,
    heartbeat_at: null,
    id: JOB_1_ID,
    job_type: "geocode_dataset",
    progress_current: 3,
    progress_total: 10,
    result: null,
    started_at: "2026-12-20T10:00:01.000000+00:00",
    status: "running",
    updated_at: "2026-12-20T10:00:02.000000+00:00",
    workspace_id: WORKSPACE_A_ID,
    ...overrides,
  };
}

/** Builds default `JobHttp.send` options for deterministic unit tests. */
export function makeSendOptions(
  overrides: Readonly<Partial<JobHttpSendOptions>> = {},
): JobHttpSendOptions {
  return {
    op: { kind: "byId", jobId: JOB_1_ID },
    userId: USER_A_ID,
    accessToken: "bearer-token-a",
    supabaseUrl: "https://api.example.test",
    supabaseAnonKey: "anon-public-key",
    fetchImpl: vi.fn<typeof fetch>(),
    isCurrent: () => {
      return true;
    },
    ...overrides,
  };
}

type HostileCancelMode =
  | "resolve"
  | "syncThrow"
  | "reject"
  | "bodyGetterThrow";

function _attachHostileBody(
  options: Readonly<{
    response: Response;
    cancelMode: HostileCancelMode;
    onCancel?: () => void;
  }>,
): void {
  const { response, cancelMode, onCancel } = options;
  if (cancelMode === "bodyGetterThrow") {
    Object.defineProperty(response, "body", {
      get: () => {
        onCancel?.();
        throw new Error(`body:${PRIVATE_SENTINEL}`);
      },
    });
    return;
  }
  Object.defineProperty(response, "body", {
    value: {
      cancel: () => {
        onCancel?.();
        if (cancelMode === "syncThrow") {
          throw new Error(`sync-cancel:${PRIVATE_SENTINEL}`);
        }
        if (cancelMode === "reject") {
          return Promise.reject(new Error(`async-cancel:${PRIVATE_SENTINEL}`));
        }
        return Promise.resolve();
      },
    },
  });
}

/** Builds a real `Response` whose body reading or cancellation throws. */
export function makeHostileResponse(
  options: Readonly<{
    status: number;
    cancelMode?: HostileCancelMode;
    onCancel?: () => void;
    onRead?: () => void;
  }>,
): Response {
  const { status, cancelMode = "resolve", onCancel, onRead } = options;
  const response = new Response(status === 204 ? null : PRIVATE_SENTINEL, {
    status,
  });
  Object.defineProperty(response, "text", {
    value: () => {
      onRead?.();
      throw new Error(`text:${PRIVATE_SENTINEL}`);
    },
  });
  Object.defineProperty(response, "json", {
    value: () => {
      onRead?.();
      return Promise.reject(new Error(`json:${PRIVATE_SENTINEL}`));
    },
  });
  _attachHostileBody({ response, cancelMode, onCancel });
  return response;
}
