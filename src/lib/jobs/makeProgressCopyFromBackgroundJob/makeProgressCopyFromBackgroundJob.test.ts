import { describe, expect, it } from "vitest";
import { BackgroundJobParsers } from "$/models/jobs/BackgroundJob/BackgroundJob";
import { makeProgressCopyFromBackgroundJob } from "@/lib/jobs/makeProgressCopyFromBackgroundJob/makeProgressCopyFromBackgroundJob";
import { createBackgroundJobFixture } from "@/test-utils/createBackgroundJobFixture";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";

function _makeJob(
  overrides?: Readonly<Partial<BackgroundJob.T<"DBRead">>>,
): BackgroundJob.T {
  return BackgroundJobParsers.fromDBReadToModelRead(
    createBackgroundJobFixture(overrides),
  );
}

function _phaseOf(
  options: Readonly<{ job: BackgroundJob.T; isCancelling?: boolean }>,
): ReturnType<typeof makeProgressCopyFromBackgroundJob>["phase"] {
  return makeProgressCopyFromBackgroundJob(options).phase;
}

describe("makeProgressCopyFromBackgroundJob", () => {
  it("maps a queued job to waiting with its jobType preserved", () => {
    const job = _makeJob({ status: "queued" });

    expect(
      makeProgressCopyFromBackgroundJob({ job, isCancelling: false }),
    ).toEqual({
      jobType: "geocode_dataset",
      phase: { kind: "waiting" },
    });
  });

  it("maps a running job to running with current and total counts", () => {
    const job = _makeJob({
      status: "running",
      progress_current: 12,
      progress_total: 40,
    });

    expect(_phaseOf({ job })).toEqual({
      kind: "running",
      current: 12,
      total: 40,
    });
  });

  it("maps active queued and running jobs to cancelling when cancel is pending", () => {
    const queued = _makeJob({ status: "queued" });
    const running = _makeJob({
      status: "running",
      progress_current: 3,
      progress_total: 10,
    });

    expect(_phaseOf({ job: queued, isCancelling: true })).toEqual({
      kind: "cancelling",
    });
    expect(_phaseOf({ job: running, isCancelling: true })).toEqual({
      kind: "cancelling",
    });
  });

  it("ignores pending cancellation once a job reaches a terminal status", () => {
    const cancelled = _makeJob({ status: "cancelled" });
    const succeeded = _makeJob({
      status: "succeeded",
      result: { foundCount: 2, notFoundCount: 1 },
    });
    const failed = _makeJob({
      status: "failed",
      error_code: "gave_up",
    });

    expect(_phaseOf({ job: cancelled, isCancelling: true })).toEqual({
      kind: "cancelled",
    });
    expect(_phaseOf({ job: succeeded, isCancelling: true })).toEqual({
      kind: "succeeded",
      foundCount: 2,
      totalCount: 3,
    });
    expect(_phaseOf({ job: failed, isCancelling: true })).toEqual({
      kind: "failed",
      errorCode: "gave_up",
    });
  });

  it("computes succeeded total from found plus not found, excluding lookupCount", () => {
    const success = _makeJob({
      status: "succeeded",
      result: { foundCount: 87, notFoundCount: 6, lookupCount: 150 },
    });

    expect(_phaseOf({ job: success })).toEqual({
      kind: "succeeded",
      foundCount: 87,
      totalCount: 93,
    });
  });

  it.each([
    {
      name: "zero of zero",
      result: { foundCount: 0, notFoundCount: 0 },
      expected: { kind: "succeeded", foundCount: 0, totalCount: 0 },
    },
    {
      name: "one of one",
      result: { foundCount: 1, notFoundCount: 0, remainingCount: 0 },
      expected: { kind: "succeeded", foundCount: 1, totalCount: 1 },
    },
    {
      name: "zero of one",
      result: { foundCount: 0, notFoundCount: 1 },
      expected: { kind: "succeeded", foundCount: 0, totalCount: 1 },
    },
  ])("preserves valid succeeded counts for $name", ({ result, expected }) => {
    const job = _makeJob({ status: "succeeded", result });
    expect(_phaseOf({ job })).toEqual(expected);
  });

  it("maps allowance_reached with positive remainingCount to stoppedAtAllowance", () => {
    const limited = _makeJob({
      status: "succeeded",
      result: {
        foundCount: 1,
        notFoundCount: 0,
        remainingCount: 2,
        lookupCount: 1,
        stoppedReason: "allowance_reached",
      },
    });

    expect(_phaseOf({ job: limited })).toEqual({
      kind: "stoppedAtAllowance",
      foundCount: 1,
      totalCount: 3,
      remainingCount: 2,
    });
  });

  it.each([
    { name: "missing result", result: null },
    { name: "missing notFoundCount", result: { foundCount: 5 } },
    { name: "missing foundCount", result: { notFoundCount: 5 } },
    {
      name: "negative foundCount",
      result: { foundCount: -1, notFoundCount: 2 },
    },
    {
      name: "fractional notFoundCount",
      result: { foundCount: 1, notFoundCount: 1.5 },
    },
    {
      name: "non-numeric remainingCount",
      result: { foundCount: 1, notFoundCount: 0, remainingCount: "2" },
    },
    {
      name: "unsafe total overflow",
      result: { foundCount: Number.MAX_SAFE_INTEGER, notFoundCount: 1 },
    },
    {
      name: "allowance_reached with zero remainingCount",
      result: {
        foundCount: 1,
        notFoundCount: 2,
        remainingCount: 0,
        stoppedReason: "allowance_reached",
      },
    },
    {
      name: "positive remainingCount without allowance_reached",
      result: { foundCount: 1, notFoundCount: 0, remainingCount: 2 },
    },
    {
      name: "unknown stoppedReason",
      result: {
        foundCount: 1,
        notFoundCount: 0,
        remainingCount: 2,
        stoppedReason: "private-sentinel",
      },
    },
    {
      name: "negative lookupCount",
      result: { foundCount: 1, notFoundCount: 0, lookupCount: -3 },
    },
  ])(
    "falls back to finished for invalid or inconsistent summary: $name",
    ({ result }) => {
      const badCounts = _makeJob({ status: "succeeded", result });
      expect(_phaseOf({ job: badCounts })).toEqual({ kind: "finished" });
    },
  );

  it.each([
    "provider_unavailable",
    "daily_capacity_reached",
    "gave_up",
    "invalid_payload",
    "unsupported_job_type",
    "geocoding_reconciliation_required",
    "geocoding_settings_changed",
    "geocoding_store_unavailable",
  ] as const)("preserves known failure error code %s", (errorCode) => {
    const job = _makeJob({ status: "failed", error_code: errorCode });
    expect(_phaseOf({ job })).toEqual({ kind: "failed", errorCode });
  });

  it("maps missing or unrecognized failure error codes to unknown", () => {
    const missingCode = _makeJob({ status: "failed", error_code: null });
    const unknownCode = _makeJob({
      status: "failed",
      error_code: "private-sentinel",
    });

    expect(_phaseOf({ job: missingCode })).toEqual({
      kind: "failed",
      errorCode: "unknown",
    });
    expect(_phaseOf({ job: unknownCode })).toEqual({
      kind: "failed",
      errorCode: "unknown",
    });
  });
});
