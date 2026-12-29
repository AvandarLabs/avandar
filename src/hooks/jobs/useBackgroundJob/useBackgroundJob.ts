import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { BackgroundJobKeys } from "@/clients/jobs/BackgroundJobClient/BackgroundJobKeys";
import { useBackgroundJobRead } from "@/hooks/jobs/useBackgroundJob/useBackgroundJobRead";
import { BackgroundJobPolling } from "@/lib/jobs/BackgroundJobPolling/BackgroundJobPolling";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { WatchedBackgroundJobsStoreScopeHelpers } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStoreScopeHelpers";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type {
  JobScope,
  JobSessionSnapshot,
} from "$/ServerApiClient/jobs/JobSession/JobSession";
import type { QueryClient } from "@tanstack/react-query";

/** Public background job status returned to React consumers. */
export type UseBackgroundJobResult = Readonly<{
  job: BackgroundJob.T | undefined;
  isActive: boolean;
}>;

type BoundJobWatch = Readonly<{
  jobId: BackgroundJob.Id | undefined;
  boundScope: JobScope | undefined;
}>;

let subscriberCounter = 0;

function _makeSubscriberId(): string {
  subscriberCounter += 1;
  return `bg-job-sub-${subscriberCounter}`;
}

function _getLiveOwnerScope(
  sessionSnapshot: JobSessionSnapshot,
): JobScope | undefined {
  if (
    JobSession.isTransitioning() ||
    (sessionSnapshot.state !== "ready" && sessionSnapshot.state !== "suspended")
  ) {
    return undefined;
  }
  return sessionSnapshot.scope;
}

function _makeBoundWatch(options: {
  jobId: BackgroundJob.Id | undefined;
  liveScope: JobScope | undefined;
}): BoundJobWatch {
  return {
    jobId: options.jobId,
    boundScope: options.jobId === undefined ? undefined : options.liveScope,
  };
}

function _selectActiveBinding(options: {
  binding: BoundJobWatch;
  jobId: BackgroundJob.Id | undefined;
  liveScope: JobScope | undefined;
}): {
  effective: BoundJobWatch;
  shouldUpdate: boolean;
  activeScope: JobScope | undefined;
  activeJobId: BackgroundJob.Id | undefined;
} {
  const { binding, jobId, liveScope } = options;
  const shouldUpdate = binding.jobId !== jobId;
  const effective = shouldUpdate
    ? _makeBoundWatch({ jobId, liveScope })
    : binding;
  const matches =
    effective.boundScope !== undefined &&
    liveScope !== undefined &&
    WatchedBackgroundJobsStoreScopeHelpers.isSameScope({
      first: effective.boundScope,
      second: liveScope,
    });
  const activeScope = matches ? effective.boundScope : undefined;
  return {
    effective,
    shouldUpdate,
    activeScope,
    activeJobId: activeScope === undefined ? undefined : effective.jobId,
  };
}

function _cleanupSubscription(options: {
  queryClient: QueryClient;
  scope: Readonly<JobScope>;
  id: BackgroundJob.Id;
  subscriber: string;
}): void {
  const { queryClient, scope, id, subscriber } = options;
  const wasOwner =
    WatchedBackgroundJobsStore.get(scope, id)?.owner === subscriber;
  if (wasOwner) {
    void queryClient.cancelQueries({
      queryKey: BackgroundJobKeys.byId(scope, id),
      exact: true,
    });
  }
  WatchedBackgroundJobsStore.release(scope, id, subscriber);
  if (
    !WatchedBackgroundJobsStoreScopeHelpers.isScopeAllowedByLiveSession(scope)
  ) {
    WatchedBackgroundJobsStore.clearScope(scope);
    const scopeKey = BackgroundJobKeys.scope(scope);
    void queryClient.cancelQueries({ queryKey: scopeKey });
    queryClient.removeQueries({ queryKey: scopeKey });
  }
}

function _subscribeWatch(options: {
  queryClient: QueryClient;
  scope: Readonly<JobScope> | undefined;
  id: BackgroundJob.Id | undefined;
  subscriber: string;
}): (() => void) | undefined {
  const { queryClient, scope, id, subscriber } = options;
  if (scope === undefined || id === undefined) {
    return undefined;
  }
  WatchedBackgroundJobsStore.follow(scope, id);
  WatchedBackgroundJobsStore.claim(scope, id, subscriber);
  return () => {
    _cleanupSubscription({ queryClient, scope, id, subscriber });
  };
}

/**
 * Watches one server background job ID within its initiating `JobSession`
 * scope, coordinates single-observer polling and panel progress through
 * `WatchedBackgroundJobsStore`, and returns the latest confirmed job row and
 * active flag.
 *
 * Use it in views or shell reattachers that display or react to a running job,
 * such as a dataset location-finding run.
 */
export function useBackgroundJob(
  jobId: BackgroundJob.Id | undefined,
): UseBackgroundJobResult {
  const queryClient = useQueryClient();
  const [subscriber] = useState(_makeSubscriberId);
  const sessionSnapshot = useSyncExternalStore(
    JobSession.subscribe,
    JobSession.getSnapshot,
    JobSession.getSnapshot,
  );
  useSyncExternalStore(
    WatchedBackgroundJobsStore.subscribe,
    WatchedBackgroundJobsStore.getVersion,
    WatchedBackgroundJobsStore.getVersion,
  );
  const liveScope = _getLiveOwnerScope(sessionSnapshot);
  const [binding, setBinding] = useState<BoundJobWatch>(() => {
    return _makeBoundWatch({ jobId, liveScope });
  });
  const selected = _selectActiveBinding({ binding, jobId, liveScope });
  if (selected.shouldUpdate) {
    setBinding(selected.effective);
  }
  const { activeScope, activeJobId } = selected;
  useEffect(() => {
    return _subscribeWatch({
      queryClient,
      scope: activeScope,
      id: activeJobId,
      subscriber,
    });
  }, [activeScope, activeJobId, subscriber, queryClient]);
  useBackgroundJobRead(activeScope, activeJobId, subscriber);
  const job =
    activeScope && activeJobId
      ? WatchedBackgroundJobsStore.get(activeScope, activeJobId)?.lastRow
      : undefined;
  return useMemo(() => {
    return { job, isActive: BackgroundJobPolling.isActive(job) };
  }, [job]);
}
