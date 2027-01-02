/** One press of "Find locations" with the test dataset's agreement. */
import { uuid } from "$/lib/uuid";
import {
  TEST_CHAINS,
  TEST_DATASET_ID,
  TEST_JOB_ID,
  TEST_USER_ID,
  TEST_WORKSPACE_ID,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.dataset.fixtures";
import { startLocationsRun } from "@/views/DataManagerApp/FindLocationsModal/RunStep/startLocationsRun/startLocationsRun";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { RunStartOutcome } from "@/views/DataManagerApp/FindLocationsModal/RunStep/startLocationsRun/startLocationsRun";

/** The outcome of an accepted run. */
export const STARTED = {
  /** The run was accepted. */
  kind: "started",

  /** The accepted run. */
  jobId: TEST_JOB_ID,
};

/** A run other than the usual one. */
export const OTHER_JOB_ID = uuid<BackgroundJob.Id>();

/** Text that must never reach a log. */
export const PRIVATE_SENTINEL = "synthetic-private-address-5521";

type StartOptions = Parameters<typeof startLocationsRun>[0];

/** Starts a run of the test addresses, with `options` in place of any part. */
export function startTestRun(
  options: Partial<StartOptions> &
    Pick<StartOptions, "services" | "expectedBinding">,
): Promise<RunStartOutcome> {
  return startLocationsRun({
    datasetId: TEST_DATASET_ID,
    workspaceId: TEST_WORKSPACE_ID,
    userId: TEST_USER_ID,
    chains: TEST_CHAINS,
    ...options,
  });
}

/** A call that fails with `error`. */
export function rejectWith(error: unknown): () => Promise<never> {
  return async () => {
    throw error;
  };
}
