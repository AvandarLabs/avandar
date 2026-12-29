import { useMutation } from "@avandar/query-hooks";
import { onlineManager } from "@tanstack/react-query";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from "react";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { BackgroundJobCancelHelpers } from "@/hooks/jobs/useBackgroundJob/BackgroundJobCancelHelpers";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobScope } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type { CancelLifecycle } from "@/hooks/jobs/useBackgroundJob/BackgroundJobCancelHelpers";
import type { RefObject } from "react";

const JOB_SUB = JobSession.subscribe;
const GET_SESSION = JobSession.getSnapshot;
const WATCH_SUB = WatchedBackgroundJobsStore.subscribe;
const WATCH_VER = WatchedBackgroundJobsStore.getVersion;

function _subOnline(listener: () => void): () => void {
  return onlineManager.subscribe(() => {
    listener();
  });
}

function _getOnline(): boolean {
  return onlineManager.isOnline();
}

function _bindCancelLifecycle(options: {
  lifecycleRef: RefObject<CancelLifecycle | undefined>;
  scope: JobScope | undefined;
  jobId: BackgroundJob.Id | undefined;
}): () => void {
  const { lifecycleRef, scope, jobId } = options;
  const lifecycle = BackgroundJobCancelHelpers.createLifecycle({
    scope,
    jobId,
  });
  lifecycleRef.current = lifecycle;
  return () => {
    lifecycle.active = false;
    const controller = lifecycle.activeController;
    lifecycle.activeController = undefined;
    controller?.abort();
    if (lifecycle.activeLease !== undefined) {
      WatchedBackgroundJobsStore.abandonCancel(lifecycle.activeLease);
    }
  };
}

/**
 * Returns a gated cancellation callback for one confirmed active background job
 * in `scope`, or `undefined` when offline, suspended, unconfirmed, terminal, or
 * already cancelling. Reserves an exclusive lease before dispatching through
 * the fenced cancel RPC and reconciles via a fresh read after every settlement.
 *
 * Used by `useBackgroundJob` and `BackgroundJobsReattacher`.
 */
export function useCancelBackgroundJob(
  options: Readonly<{
    scope: Readonly<JobScope> | undefined;
    jobId: BackgroundJob.Id | undefined;
    reconcile: () => void;
  }>,
): (() => void) | undefined {
  const { scope, jobId, reconcile } = options;
  useSyncExternalStore(JOB_SUB, GET_SESSION, GET_SESSION);
  useSyncExternalStore(WATCH_SUB, WATCH_VER, WATCH_VER);
  const isOnline = useSyncExternalStore(_subOnline, _getOnline, _getOnline);
  const platform = scope?.platform;
  const userId = scope?.userId;
  const gen = scope?.generation;
  const main = scope?.platform === "desktop" ? scope.mainGeneration : undefined;
  const { normScope, normJobId, mutationKey } = useMemo(() => {
    const keyInput = { platform, userId, gen, main, jobId };
    return BackgroundJobCancelHelpers.buildCancelKeys(keyInput);
  }, [platform, userId, gen, main, jobId]);
  const reconcileRef = useRef(reconcile);
  useEffect(() => {
    reconcileRef.current = reconcile;
  }, [reconcile]);
  const lifecycleRef = useRef<CancelLifecycle | undefined>(undefined);
  useEffect(() => {
    const bindInput = { lifecycleRef, scope: normScope, jobId: normJobId };
    return _bindCancelLifecycle(bindInput);
  }, [normScope, normJobId]);
  const mutationInput = { mutationKey, reconcileRef };
  const [mutate] = useMutation(
    BackgroundJobCancelHelpers.buildMutationOptions(mutationInput),
  );
  const onCancel = useCallback(() => {
    const params = { scope: normScope, jobId: normJobId, lifecycleRef, mutate };
    BackgroundJobCancelHelpers.triggerCancel(params);
  }, [normScope, normJobId, mutate]);
  const offer = { scope: normScope, jobId: normJobId, isOnline };
  return BackgroundJobCancelHelpers.canOfferCancel(offer)
    ? onCancel
    : undefined;
}
