import { describe, expect, it } from "vitest";
import { BackgroundJobParsers } from "$/models/jobs/BackgroundJob/BackgroundJob.ts";

const QUEUED_JOB_ROW = {
  attempt_count: 0,
  created_at: "2026-12-20T10:00:00.123456+00:00",
  created_by: "11111111-1111-4111-8111-111111111111",
  dataset_id: "22222222-2222-4222-8222-222222222222",
  error_code: null,
  finished_at: null,
  heartbeat_at: null,
  id: "33333333-3333-4333-8333-333333333333",
  job_type: "geocode_dataset" as const,
  progress_current: 0,
  progress_total: 0,
  result: null,
  started_at: null,
  status: "queued" as const,
  updated_at: "2026-12-20T10:00:00.123456+00:00",
  workspace_id: "44444444-4444-4444-8444-444444444444",
};

describe("BackgroundJobParsers", () => {
  it("reads a queued job, turning nulls into undefined", () => {
    const job = BackgroundJobParsers.fromDBReadToModelRead(QUEUED_JOB_ROW);

    expect(job).toEqual({
      attemptCount: 0,
      createdAt: "2026-12-20T10:00:00.123456+00:00",
      createdBy: "11111111-1111-4111-8111-111111111111",
      datasetId: "22222222-2222-4222-8222-222222222222",
      errorCode: undefined,
      finishedAt: undefined,
      heartbeatAt: undefined,
      id: "33333333-3333-4333-8333-333333333333",
      jobType: "geocode_dataset",
      progressCurrent: 0,
      progressTotal: 0,
      result: undefined,
      startedAt: undefined,
      status: "queued",
      updatedAt: "2026-12-20T10:00:00.123456+00:00",
      workspaceId: "44444444-4444-4444-8444-444444444444",
    });
  });

  it("keeps the keys of a finished job's result as stored", () => {
    const job = BackgroundJobParsers.fromDBReadToModelRead({
      ...QUEUED_JOB_ROW,
      finished_at: "2026-12-20T10:05:00+00:00",
      result: { located_count: 2, not_located_count: 1 },
      status: "succeeded",
    });

    expect(job.result).toEqual({ located_count: 2, not_located_count: 1 });
    expect(job.status).toBe("succeeded");
  });

  it("rejects a row with an unknown status", () => {
    expect(() => {
      return BackgroundJobParsers.DBReadSchema.parse({
        ...QUEUED_JOB_ROW,
        status: "paused",
      });
    }).toThrow();
  });
});
