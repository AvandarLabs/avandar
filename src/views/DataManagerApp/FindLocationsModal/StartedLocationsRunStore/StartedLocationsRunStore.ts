import { createExternalStore } from "@/lib/utils/state/createExternalStore";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";

/** Whose run it is, and the dataset it finds locations for. */
type RunOwner = Readonly<{ userId: string; datasetId: Dataset.Id }>;

type StartedRun = RunOwner & Readonly<{ jobId: BackgroundJob.Id }>;

function _makeKey({ datasetId, userId }: RunOwner): string {
  return `${userId}:${datasetId}`;
}

/**
 * The newest run each person started per dataset in this tab, until the page
 * of that dataset shows its locations. It outlives the page, so a refresh
 * that failed is tried again when the person returns. Read and change it
 * through `useStartedLocationsRun`.
 */
export const StartedLocationsRunStore = createExternalStore({
  initialState: { jobIdByOwner: new Map<string, BackgroundJob.Id>() },
  builder: ({ jobIdByOwner }) => {
    return {
      getters: {
        /** The run to follow for this person and dataset, if any. */
        getJobId: (owner: RunOwner): BackgroundJob.Id | undefined => {
          return jobIdByOwner.get(_makeKey(owner));
        },
      },
      updaters: {
        /** Follows a run that just started, instead of any earlier one. */
        follow: (run: StartedRun): void => {
          jobIdByOwner.set(_makeKey(run), run.jobId);
        },
        /** Stops following `run`, unless a newer one took its place. */
        unfollow: (run: StartedRun): void => {
          const key = _makeKey(run);
          if (jobIdByOwner.get(key) === run.jobId) {
            jobIdByOwner.delete(key);
          }
        },
        /** Test-only: forgets every run. */
        resetForTests: (): void => {
          jobIdByOwner.clear();
        },
      },
    };
  },
});
