import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { BackgroundJobKeys } from "@/clients/jobs/BackgroundJobClient/BackgroundJobKeys";
import { BackgroundJobProgressMirror } from "@/hooks/jobs/useBackgroundJob/BackgroundJobProgressMirror";
import { useBackgroundJobRead } from "@/hooks/jobs/useBackgroundJob/useBackgroundJobRead";
import { useCancelBackgroundJob } from "@/hooks/jobs/useBackgroundJob/useCancelBackgroundJob";
import { BackgroundJobPolling } from "@/lib/jobs/BackgroundJobPolling/BackgroundJobPolling";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { WatchedBackgroundJobsStoreScopeHelpers } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStoreScopeHelpers";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type {
  JobScope,
  JobSessionSnapshot,
} from "$/ServerApiClient/jobs/JobSession/JobSession";
import type { WatchedBackgroundJob } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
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

const JOB_SUB = JobSession.subscribe;
const GET_SESSION = JobSession.getSnapshot;
const WATCH_SUB = WatchedBackgroundJobsStore.subscribe;
const WATCH_VER = WatchedBackgroundJobsStore.getVersion;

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

type SyncOwnerCancelOptions = Readonly<{
  scope: Readonly<JobScope> | undefined;
  jobId: BackgroundJob.Id | undefined;
  subscriber: string;
  isOwner: boolean;
  onCancel: (() => void) | undefined;
  syncKey: string;
}>;

function _makeCancelSyncKey(
  watch: WatchedBackgroundJob | undefined,
): string {
  if (watch === undefined) {
    return "";
  }
  const {
    incarnation,
    localId,
    readSequence,
    confirmedRevision,
    hasTransientReadFailure,
    cancellation,
  } = watch;
  return [
    incarnation,
    localId ?? "",
    readSequence,
    confirmedRevision ?? "",
    hasTransientReadFailure,
    cancellation.status,
    cancellation.awaitingConfirmation,
    cancellation.attempt,
    cancellation.feedback ?? "",
  ].join(":");
}

function _syncOwnerCancelAction(
  options: SyncOwnerCancelOptions,
): (() => void) | undefined {
  const { scope, jobId, subscriber, isOwner, onCancel, syncKey } = options;
  if (scope === undefined || jobId === undefined || !isOwner || !syncKey) {
    return undefined;
  }
  BackgroundJobProgressMirror.syncCancelAction({ scope, jobId, onCancel });
  return () => {
    if (onCancel === undefined) {
      return;
    }
    const current = WatchedBackgroundJobsStore.get(scope, jobId);
    if (current === undefined || current.owner !== subscriber) {
      BackgroundJobProgressMirror.detachCancelAction({
        scope,
        jobId,
        expectedOnCancel: onCancel,
      });
    }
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
  const session = useSyncExternalStore(JOB_SUB, GET_SESSION, GET_SESSION);
  useSyncExternalStore(WATCH_SUB, WATCH_VER, WATCH_VER);
  const liveScope = _getLiveOwnerScope(session);
  const [binding, setBinding] = useState<BoundJobWatch>(() => {
    return _makeBoundWatch({ jobId, liveScope });
  });
  const selected = _selectActiveBinding({ binding, jobId, liveScope });
  if (selected.shouldUpdate) {
    setBinding(selected.effective);
  }
  const { activeScope: scope, activeJobId: id } = selected;
  useEffect(() => {
    return _subscribeWatch({ queryClient, scope, id, subscriber });
  }, [scope, id, subscriber, queryClient]);
  const { reconcile } = useBackgroundJobRead(scope, id, subscriber);
  const onCancel = useCancelBackgroundJob({ scope, jobId: id, reconcile });
  const watch =
    scope && id ? WatchedBackgroundJobsStore.get(scope, id) : undefined;
  const isOwner = watch !== undefined && watch.owner === subscriber;
  const syncKey = _makeCancelSyncKey(watch);
  useEffect(() => {
    return _syncOwnerCancelAction({
      scope,
      jobId: id,
      subscriber,
      isOwner,
      onCancel,
      syncKey,
    });
  }, [scope, id, subscriber, isOwner, onCancel, syncKey]);
  const job = watch?.lastRow;
  return useMemo(() => {
    return { job, isActive: BackgroundJobPolling.isActive(job) };
  }, [job]);
}
