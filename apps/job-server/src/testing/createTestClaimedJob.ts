import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { ClaimedJob } from "@job-server/jobStore/JobStore.types";

const DEFAULT_CLAIM_ID = "55555555-5555-4555-8555-555555555555";

type TestClaimedJobOverrides = Readonly<{
  job?: Partial<BackgroundJob.T>;
  payload?: unknown;
  state?: unknown;
  claimId?: string;
}>;

/** Builds a claimed job on its first attempt, for tests. */
export function createTestClaimedJob(
  overrides: TestClaimedJobOverrides = {},
): ClaimedJob {
  const job: BackgroundJob.T = {
    attemptCount: 1,
    createdAt: "2026-12-20T10:00:00+00:00",
    createdBy:
      "11111111-1111-4111-8111-111111111111" as BackgroundJob.T["createdBy"],
    datasetId:
      "22222222-2222-4222-8222-222222222222" as BackgroundJob.T["datasetId"],
    errorCode: undefined,
    finishedAt: undefined,
    heartbeatAt: "2026-12-20T10:00:00+00:00",
    id: "33333333-3333-4333-8333-333333333333" as BackgroundJob.Id,
    jobType: "geocode_dataset",
    progressCurrent: 0,
    progressTotal: 0,
    result: undefined,
    startedAt: "2026-12-20T10:00:00+00:00",
    status: "running",
    updatedAt: "2026-12-20T10:00:00+00:00",
    workspaceId:
      "44444444-4444-4444-8444-444444444444" as BackgroundJob.T["workspaceId"],
    ...overrides.job,
  };
  return {
    job,
    payload: "payload" in overrides ? overrides.payload : { stepCount: 2 },
    state: "state" in overrides ? overrides.state : {},
    claimId: overrides.claimId ?? DEFAULT_CLAIM_ID,
  };
}
