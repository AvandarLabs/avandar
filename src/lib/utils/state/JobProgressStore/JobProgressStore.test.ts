import { afterEach, describe, expect, it, vi } from "vitest";
import { JobProgressStore } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobScope } from "$/ServerApiClient/jobs/JobSession/JobSession";

const REMOTE_JOB_ID =
  "33333333-3333-4333-8333-333333333333" as BackgroundJob.Id;
const TEST_SCOPE: JobScope = {
  platform: "web",
  userId: "11111111-1111-4111-8111-111111111111",
  generation: 1,
};

describe("JobProgressStore", () => {
  afterEach(() => {
    JobProgressStore.getAllJobs().forEach(({ id }) => {
      JobProgressStore.finishJob(id);
    });
  });
  it("starts a job in the indeterminate state with the given label", () => {
    const jobId = JobProgressStore.startJob("Downloading model");

    expect(JobProgressStore.getJob(jobId)).toEqual({
      status: "indeterminate",
      label: "Downloading model",
      detail: undefined,
    });

    JobProgressStore.finishJob(jobId);
  });

  it("replaces a job's entry on update, including switching status", () => {
    const jobId = JobProgressStore.startJob("Uploading dataset");

    JobProgressStore.updateJob(jobId, {
      status: "determinate",
      label: "Uploading dataset",
      current: 3,
      total: 10,
    });

    expect(JobProgressStore.getJob(jobId)).toEqual({
      status: "determinate",
      label: "Uploading dataset",
      current: 3,
      total: 10,
    });

    JobProgressStore.finishJob(jobId);
  });

  it("does nothing when updating a job id that was already finished", () => {
    const jobId = JobProgressStore.startJob("Uploading dataset");
    JobProgressStore.finishJob(jobId);

    JobProgressStore.updateJob(jobId, {
      status: "determinate",
      label: "Uploading dataset",
      current: 1,
      total: 1,
    });

    expect(JobProgressStore.getJob(jobId)).toBeUndefined();
  });

  it("removes the entry entirely when a job finishes", () => {
    const jobId = JobProgressStore.startJob("Downloading model");
    JobProgressStore.finishJob(jobId);

    expect(JobProgressStore.getJob(jobId)).toBeUndefined();
  });

  it("moves a job to the error state, keeping its label, when it fails", () => {
    const jobId = JobProgressStore.startJob("Refreshing Facility records");

    JobProgressStore.failJob(jobId, "Network error");

    expect(JobProgressStore.getJob(jobId)).toEqual({
      status: "error",
      label: "Refreshing Facility records",
      message: "Network error",
    });

    JobProgressStore.finishJob(jobId);
  });

  it("does nothing when failing a job id that was already finished", () => {
    const jobId = JobProgressStore.startJob("Refreshing Facility records");
    JobProgressStore.finishJob(jobId);

    JobProgressStore.failJob(jobId, "Network error");

    expect(JobProgressStore.getJob(jobId)).toBeUndefined();
  });

  it("gives two jobs started back to back distinct ids and independent state", () => {
    const firstJobId = JobProgressStore.startJob("First job");
    const secondJobId = JobProgressStore.startJob("Second job");

    expect(firstJobId).not.toBe(secondJobId);

    JobProgressStore.updateJob(firstJobId, {
      status: "determinate",
      label: "First job",
      current: 1,
      total: 2,
    });

    expect(JobProgressStore.getJob(secondJobId)).toEqual({
      status: "indeterminate",
      label: "Second job",
      detail: undefined,
    });

    JobProgressStore.finishJob(firstJobId);
    JobProgressStore.finishJob(secondJobId);
  });

  it("lists every live job from getAllJobs", () => {
    const jobId = JobProgressStore.startJob("Downloading model");

    expect(JobProgressStore.getAllJobs()).toEqual([
      {
        id: jobId,
        entry: {
          status: "indeterminate",
          label: "Downloading model",
          detail: undefined,
        },
      },
    ]);

    JobProgressStore.finishJob(jobId);
  });

  it("moves a live job to done with its label preserved and onCancel removed", () => {
    const cancel = vi.fn();
    const id = JobProgressStore.startJob("Finding locations");
    JobProgressStore.updateJob(id, {
      status: "determinate",
      label: "Finding locations",
      current: 2,
      total: 4,
      onCancel: cancel,
    });

    JobProgressStore.completeJob(id, "Found 4 of 4 locations");

    expect(JobProgressStore.getJob(id)).toEqual({
      status: "done",
      label: "Finding locations",
      message: "Found 4 of 4 locations",
    });

    JobProgressStore.finishJob(id);
  });

  it("does not resurrect a finished job when completeJob is called", () => {
    const dismissedId = JobProgressStore.startJob("Finding locations");
    JobProgressStore.finishJob(dismissedId);

    JobProgressStore.completeJob(dismissedId, "Finished.");

    expect(JobProgressStore.getJob(dismissedId)).toBeUndefined();
  });

  it("removes onCancel when failJob moves an active entry to error", () => {
    const id = JobProgressStore.startJob("Finding locations");
    JobProgressStore.updateJob(id, {
      status: "indeterminate",
      label: "Finding locations",
      onCancel: vi.fn(),
    });

    JobProgressStore.failJob(id, "Failed");

    expect(JobProgressStore.getJob(id)).toEqual({
      status: "error",
      label: "Finding locations",
      message: "Failed",
    });

    JobProgressStore.finishJob(id);
  });

  it("allocates a separate local JobId and replaces background entries atomically via putBackgroundJob", () => {
    const cancel = vi.fn();
    const localId = JobProgressStore.putBackgroundJob(undefined, {
      status: "determinate",
      label: "Finding locations",
      current: 2,
      total: 4,
      onCancel: cancel,
      background: {
        scope: TEST_SCOPE,
        jobId: REMOTE_JOB_ID,
        copy: {
          jobType: "geocode_dataset",
          phase: { kind: "running", current: 2, total: 4 },
        },
      },
    });

    expect(localId).not.toBe(REMOTE_JOB_ID);
    expect(JobProgressStore.getJob(localId)).toMatchObject({
      status: "determinate",
      onCancel: cancel,
      background: {
        scope: TEST_SCOPE,
        jobId: REMOTE_JOB_ID,
      },
    });

    const sameId = JobProgressStore.putBackgroundJob(localId, {
      status: "done",
      label: "Finding locations",
      message: "Found 4 of 4 locations",
      background: {
        scope: TEST_SCOPE,
        jobId: REMOTE_JOB_ID,
        copy: {
          jobType: "geocode_dataset",
          phase: { kind: "succeeded", foundCount: 4, totalCount: 4 },
        },
      },
    });

    expect(sameId).toBe(localId);
    expect(JobProgressStore.getJob(localId)).toEqual({
      status: "done",
      label: "Finding locations",
      message: "Found 4 of 4 locations",
      background: {
        scope: TEST_SCOPE,
        jobId: REMOTE_JOB_ID,
        copy: {
          jobType: "geocode_dataset",
          phase: { kind: "succeeded", foundCount: 4, totalCount: 4 },
        },
      },
    });

    JobProgressStore.finishJob(localId);
  });

  it("never recreates a dismissed or missing id passed to putBackgroundJob", () => {
    const dismissedId = JobProgressStore.putBackgroundJob(undefined, {
      status: "indeterminate",
      label: "Finding locations",
      background: {
        scope: TEST_SCOPE,
        jobId: REMOTE_JOB_ID,
        copy: { jobType: "geocode_dataset", phase: { kind: "waiting" } },
      },
    });
    JobProgressStore.finishJob(dismissedId);

    const returnedId = JobProgressStore.putBackgroundJob(dismissedId, {
      status: "done",
      label: "Finding locations",
      message: "Finished.",
      background: {
        scope: TEST_SCOPE,
        jobId: REMOTE_JOB_ID,
        copy: { jobType: "geocode_dataset", phase: { kind: "finished" } },
      },
    });

    expect(returnedId).toBe(dismissedId);
    expect(JobProgressStore.getJob(dismissedId)).toBeUndefined();
  });

  it("ignores generic completeJob, failJob, and unscoped updateJob on background entries", () => {
    const initialEntry = {
      status: "determinate" as const,
      label: "Finding locations",
      current: 2,
      total: 4,
      background: {
        scope: TEST_SCOPE,
        jobId: REMOTE_JOB_ID,
        copy: {
          jobType: "geocode_dataset" as const,
          phase: { kind: "running" as const, current: 2, total: 4 },
        },
      },
    };
    const localId = JobProgressStore.putBackgroundJob(undefined, initialEntry);
    const versionBefore = JobProgressStore.getVersion();

    JobProgressStore.completeJob(localId, "Done");
    JobProgressStore.failJob(localId, "Err");
    JobProgressStore.updateJob(localId, {
      status: "done",
      label: "x",
      message: "y",
    });

    expect(JobProgressStore.getVersion()).toBe(versionBefore);
    expect(JobProgressStore.getJob(localId)).toEqual(initialEntry);
  });
});
