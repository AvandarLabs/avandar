import { useSyncExternalStore } from "react";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import type { JobSessionSnapshot } from "$/ServerApiClient/jobs/JobSession/JobSession";

/**
 * Returns the current `JobSession` snapshot and re-renders the caller whenever
 * that session or any watch in `WatchedBackgroundJobsStore` changes. Use it in
 * background job hooks and components that read watches during render, such
 * as when deciding whether a running job can be cancelled.
 */
export function useBackgroundJobSessionSubscription(): JobSessionSnapshot {
  const session = useSyncExternalStore(
    JobSession.subscribe,
    JobSession.getSnapshot,
    JobSession.getSnapshot,
  );
  useSyncExternalStore(
    WatchedBackgroundJobsStore.subscribe,
    WatchedBackgroundJobsStore.getVersion,
    WatchedBackgroundJobsStore.getVersion,
  );
  return session;
}
