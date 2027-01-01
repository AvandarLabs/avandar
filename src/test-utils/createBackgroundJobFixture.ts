import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";

/**
 * Creates a valid `background_jobs` database row fixture starting from the
 * queued geocode job baseline, applying any caller overrides. Convert the row
 * with `BackgroundJobParsers.fromDBReadToModelRead` when a model value is
 * needed, for example in client, hook, and UI tests.
 */
export function createBackgroundJobFixture(
  overrides?: Readonly<Partial<BackgroundJob.T<"DBRead">>>,
): BackgroundJob.T<"DBRead"> {
  return {
    attempt_count: 0,
    created_at: "2026-12-20T10:00:00.123456+00:00",
    created_by: "11111111-1111-4111-8111-111111111111",
    dataset_id: "22222222-2222-4222-8222-222222222222",
    error_code: null,
    finished_at: null,
    heartbeat_at: null,
    id: "33333333-3333-4333-8333-333333333333",
    job_type: "geocode_dataset",
    progress_current: 0,
    progress_total: 0,
    result: null,
    started_at: null,
    status: "queued",
    updated_at: "2026-12-20T10:00:00.123456+00:00",
    workspace_id: "44444444-4444-4444-8444-444444444444",
    ...overrides,
  };
}
