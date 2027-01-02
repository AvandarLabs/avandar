import { createExternalStore } from "@/lib/utils/state/createExternalStore";
import { WatchedBackgroundJobsStoreScopeHelpers } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStoreScopeHelpers";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobScope } from "$/ServerApiClient/jobs/JobSession/JobSession";

/** Who started a run, in which session, and for which dataset. */
type RunOwner = Readonly<{
  /** The signed-in session, which every new sign-in replaces. */
  scope: Readonly<JobScope>;
  datasetId: Dataset.Id;
  /** The access to the dataset, which changes for good once it is lost. */
  accessToken: string;
}>;

type StartedRun = RunOwner & Readonly<{ jobId: BackgroundJob.Id }>;

function _isSameOwner(
  options: Readonly<{ run: StartedRun; owner: RunOwner }>,
): boolean {
  const { owner, run } = options;
  return (
    run.accessToken === owner.accessToken &&
    WatchedBackgroundJobsStoreScopeHelpers.isSameScope({
      first: run.scope,
      second: owner.scope,
    })
  );
}

/**
 * The newest run started for each dataset in this tab, until the page of that
 * dataset shows its locations. It outlives the page, so a refresh that failed
 * is tried again when the person returns. Once the session or the access the
 * run was started with ends, nobody gets the run anymore, not even the same
 * person. Read and change it through `useStartedLocationsRun`.
 */
export const StartedLocationsRunStore = createExternalStore({
  initialState: { runByDatasetId: new Map<Dataset.Id, StartedRun>() },
  builder: ({ runByDatasetId }) => {
    const getJobId = (owner: RunOwner): BackgroundJob.Id | undefined => {
      const run = runByDatasetId.get(owner.datasetId);
      return run !== undefined && _isSameOwner({ run, owner })
        ? run.jobId
        : undefined;
    };
    return {
      getters: {
        /** The run to follow for this session and dataset, if any. */
        getJobId,
      },
      updaters: {
        /** Follows a run that just started, instead of any earlier one. */
        follow: (run: StartedRun): void => {
          runByDatasetId.set(run.datasetId, run);
        },
        /** Stops following `run`, unless a newer one took its place. */
        unfollow: (run: StartedRun): void => {
          if (getJobId(run) === run.jobId) {
            runByDatasetId.delete(run.datasetId);
          }
        },
        /** Test-only: forgets every run. */
        resetForTests: (): void => {
          runByDatasetId.clear();
        },
      },
    };
  },
});
