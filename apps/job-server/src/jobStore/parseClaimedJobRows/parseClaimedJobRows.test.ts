import { parseClaimedJobRows } from "@job-server/jobStore/parseClaimedJobRows/parseClaimedJobRows";
import { describe, expect, it } from "vitest";

const CLAIMED_JOB_ROW = {
  attempt_count: 1,
  created_at: "2026-12-20T10:00:00.123456+00:00",
  created_by: "11111111-1111-4111-8111-111111111111",
  dataset_id: null,
  error_code: null,
  finished_at: null,
  heartbeat_at: "2026-12-20T10:01:00.123456+00:00",
  id: "33333333-3333-4333-8333-333333333333",
  job_type: "geocode_dataset",
  progress_current: 0,
  progress_total: 0,
  result: null,
  started_at: "2026-12-20T10:01:00.123456+00:00",
  status: "running",
  updated_at: "2026-12-20T10:01:00.123456+00:00",
  workspace_id: "44444444-4444-4444-8444-444444444444",
};

describe("parseClaimedJobRows", () => {
  it("answers undefined when nothing was claimed", () => {
    expect(parseClaimedJobRows([])).toBeUndefined();
  });

  it("reads the claimed job and keeps its payload and state as stored", () => {
    const claimedJob = parseClaimedJobRows([
      {
        job: CLAIMED_JOB_ROW,
        payload: { step_count: 2 },
        state: { completed_steps: 1 },
      },
    ]);

    expect(claimedJob?.job.id).toBe("33333333-3333-4333-8333-333333333333");
    expect(claimedJob?.job.attemptCount).toBe(1);
    expect(claimedJob?.job.datasetId).toBeUndefined();
    expect(claimedJob?.payload).toEqual({ step_count: 2 });
    expect(claimedJob?.state).toEqual({ completed_steps: 1 });
  });

  it("treats a missing state as empty", () => {
    const claimedJob = parseClaimedJobRows([
      { job: CLAIMED_JOB_ROW, payload: null, state: null },
    ]);

    expect(claimedJob?.state).toEqual({});
  });

  it("throws when more than one row comes back", () => {
    const row = { job: CLAIMED_JOB_ROW, payload: {}, state: {} };

    expect(() => {
      return parseClaimedJobRows([row, row]);
    }).toThrow();
  });

  it("throws when the nested job row is malformed", () => {
    const malformedRow = {
      job: { ...CLAIMED_JOB_ROW, id: "not-a-uuid" },
      payload: {},
      state: {},
    };

    expect(() => {
      return parseClaimedJobRows([malformedRow]);
    }).toThrow();
  });

  it("throws when the response is not an array", () => {
    expect(() => {
      return parseClaimedJobRows(null);
    }).toThrow();
    expect(() => {
      return parseClaimedJobRows({});
    }).toThrow();
  });
});
