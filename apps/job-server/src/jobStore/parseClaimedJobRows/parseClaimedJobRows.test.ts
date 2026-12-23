import { parseClaimedJobRows } from "@job-server/jobStore/parseClaimedJobRows/parseClaimedJobRows";
import { describe, expect, it } from "vitest";

const CLAIM_ID = "55555555-5555-4555-8555-555555555555";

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

  it("throws when a single-element array contains undefined", () => {
    expect(() => {
      return parseClaimedJobRows([undefined]);
    }).toThrow();
  });

  it("reads the claimed job, claimId, payload, and state as stored", () => {
    const result = parseClaimedJobRows([
      {
        job: CLAIMED_JOB_ROW,
        payload: { step_count: 2 },
        state: { completed_steps: 1 },
        claim_id: CLAIM_ID,
      },
    ]);

    expect(result).toEqual({
      kind: "claimed",
      claimedJob: {
        job: expect.objectContaining({
          id: "33333333-3333-4333-8333-333333333333",
          attemptCount: 1,
          datasetId: undefined,
        }),
        payload: { step_count: 2 },
        state: { completed_steps: 1 },
        claimId: CLAIM_ID,
      },
    });
  });

  it("treats a missing state as empty", () => {
    const result = parseClaimedJobRows([
      { job: CLAIMED_JOB_ROW, payload: null, state: null, claim_id: CLAIM_ID },
    ]);

    expect(result).toEqual({
      kind: "claimed",
      claimedJob: expect.objectContaining({ state: {}, claimId: CLAIM_ID }),
    });
  });

  it("returns an unparseable unsupported_job_type result for an unknown future job type", () => {
    const result = parseClaimedJobRows([
      {
        job: { ...CLAIMED_JOB_ROW, job_type: "export_report" },
        payload: { format: "csv" },
        state: {},
        claim_id: CLAIM_ID,
      },
    ]);

    expect(result).toEqual({
      kind: "unparseable",
      jobId: CLAIMED_JOB_ROW.id,
      claimId: CLAIM_ID,
      errorCode: "unsupported_job_type",
    });
  });

  it("returns an unparseable invalid_payload result when the row fails schema checks with trusted IDs", () => {
    const result = parseClaimedJobRows([
      {
        job: { ...CLAIMED_JOB_ROW, status: "unexpected_status" },
        payload: {},
        state: {},
        claim_id: CLAIM_ID,
      },
    ]);

    expect(result).toEqual({
      kind: "unparseable",
      jobId: CLAIMED_JOB_ROW.id,
      claimId: CLAIM_ID,
      errorCode: "invalid_payload",
    });
  });

  it.each(["", "   "])(
    "classifies blank job_type %j as invalid_payload instead of unsupported_job_type",
    (blankJobType) => {
      const result = parseClaimedJobRows([
        {
          job: { ...CLAIMED_JOB_ROW, job_type: blankJobType },
          payload: {},
          state: {},
          claim_id: CLAIM_ID,
        },
      ]);

      expect(result).toEqual({
        kind: "unparseable",
        jobId: CLAIMED_JOB_ROW.id,
        claimId: CLAIM_ID,
        errorCode: "invalid_payload",
      });
    },
  );

  it("throws when claim_id is missing or not a UUID", () => {
    expect(() => {
      return parseClaimedJobRows([
        { job: CLAIMED_JOB_ROW, payload: {}, state: {} },
      ]);
    }).toThrow();
    expect(() => {
      return parseClaimedJobRows([
        {
          job: CLAIMED_JOB_ROW,
          payload: {},
          state: {},
          claim_id: "not-a-uuid",
        },
      ]);
    }).toThrow();
  });

  it("throws when job.id is missing or not a UUID", () => {
    expect(() => {
      return parseClaimedJobRows([
        {
          job: { ...CLAIMED_JOB_ROW, id: "not-a-uuid" },
          payload: {},
          state: {},
          claim_id: CLAIM_ID,
        },
      ]);
    }).toThrow();
    expect(() => {
      return parseClaimedJobRows([
        { job: null, payload: {}, state: {}, claim_id: CLAIM_ID },
      ]);
    }).toThrow();
  });

  it("throws when more than one row comes back", () => {
    const row = {
      job: CLAIMED_JOB_ROW,
      payload: {},
      state: {},
      claim_id: CLAIM_ID,
    };

    expect(() => {
      return parseClaimedJobRows([row, row]);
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
