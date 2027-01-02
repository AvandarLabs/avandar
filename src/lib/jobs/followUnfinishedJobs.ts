import { BackgroundJobPolling } from "@/lib/jobs/BackgroundJobPolling/BackgroundJobPolling";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { WatchedBackgroundJobsStoreScopeHelpers } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStoreScopeHelpers";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobTicket } from "$/ServerApiClient/jobs/JobSession/JobSession";

/**
 * Starts watching every unfinished job in a list just read from the server,
 * so each one shows in the progress panel. Use it after any read of the
 * person's unfinished jobs, for example when the app opens or when a start
 * request got no answer. Jobs already watched, finished, or created by
 * someone else are left alone.
 *
 * Check that `ticket` is still current before calling it.
 *
 * @param options.startedAtSequence The store's retirement sequence from
 *   before the read, so a job retired during the read does not come back.
 */
export function followUnfinishedJobs(
  options: Readonly<{
    ticket: Readonly<JobTicket>;
    jobs: readonly BackgroundJob.T[];
    startedAtSequence: number;
  }>,
): void {
  const { ticket, jobs, startedAtSequence } = options;
  const owner = ticket.scope.userId.toLowerCase();
  const seenIds = new Set<string>();
  jobs.forEach((job) => {
    const idKey = WatchedBackgroundJobsStoreScopeHelpers.normalizeJobId(job.id);
    if (
      job.createdBy.toLowerCase() !== owner ||
      !BackgroundJobPolling.isActive(job) ||
      seenIds.has(idKey)
    ) {
      return;
    }
    seenIds.add(idKey);
    WatchedBackgroundJobsStore.follow(ticket.scope, job.id, {
      startedAtSequence,
    });
  });
}
