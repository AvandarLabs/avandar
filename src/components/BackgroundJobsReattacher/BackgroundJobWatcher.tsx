import { useSyncExternalStore } from "react";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { useBackgroundJob } from "@/hooks/jobs/useBackgroundJob/useBackgroundJob";
import { WatchedBackgroundJobsStoreScopeHelpers } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStoreScopeHelpers";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobScope } from "$/ServerApiClient/jobs/JobSession/JobSession";

type Props = Readonly<{
  scope: Readonly<JobScope>;
  jobId: BackgroundJob.Id;
}>;

/**
 * Subscribes the app shell to one scoped server background job via
 * `useBackgroundJob` so polling, wake recovery, and panel updates continue
 * after the initiating view closes.
 *
 * Rendered by `BackgroundJobsReattacher`, keyed by session scope and remote
 * job ID so account or generation changes always mount a fresh subscriber.
 */
export function BackgroundJobWatcher({ scope, jobId }: Props): null {
  const session = useSyncExternalStore(
    JobSession.subscribe,
    JobSession.getSnapshot,
    JobSession.getSnapshot,
  );
  const matchesScope =
    !JobSession.isTransitioning() &&
    (session.state === "ready" || session.state === "suspended") &&
    session.scope !== undefined &&
    WatchedBackgroundJobsStoreScopeHelpers.isSameScope({
      first: session.scope,
      second: scope,
    });
  useBackgroundJob(matchesScope ? jobId : undefined);
  return null;
}
