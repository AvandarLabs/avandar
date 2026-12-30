import { useMutation } from "@avandar/query-hooks";
import { onlineManager } from "@tanstack/react-query";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from "react";
import { BackgroundJobCancelHelpers } from "@/hooks/jobs/useBackgroundJob/BackgroundJobCancelHelpers";
import { useBackgroundJobSessionSubscription } from "@/hooks/jobs/useBackgroundJobSessionSubscription/useBackgroundJobSessionSubscription";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobScope } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type { CancelLifecycle } from "@/hooks/jobs/useBackgroundJob/BackgroundJobCancelHelpers";
import type { RefObject } from "react";

function _subscribeOnline(listener: () => void): () => void {
  return onlineManager.subscribe(() => {
    listener();
  });
}

function _isTanstackOnline(): boolean {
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

function useCancelAction(
  options: Readonly<{
    cancelKeys: ReturnType<typeof BackgroundJobCancelHelpers.makeCancelKeys>;
    reconcile: () => void;
  }>,
): () => void {
  const { cancelKeys, reconcile } = options;
  const { scope, jobId, mutationKey } = cancelKeys;
  const reconcileRef = useRef(reconcile);
  useEffect(() => {
    reconcileRef.current = reconcile;
  }, [reconcile]);
  const lifecycleRef = useRef<CancelLifecycle | undefined>(undefined);
  useEffect(
    function bindCancelLifecycleToTarget() {
      return _bindCancelLifecycle({ lifecycleRef, scope, jobId });
    },
    [scope, jobId],
  );
  const [mutate] = useMutation(
    BackgroundJobCancelHelpers.makeCancelMutationOptions({
      mutationKey,
      reconcileRef,
    }),
  );
  return useCallback(() => {
    BackgroundJobCancelHelpers.triggerCancel({
      scope,
      jobId,
      lifecycleRef,
      mutate,
    });
  }, [scope, jobId, mutate]);
}

/**
 * Returns a gated cancellation callback for one confirmed active background job
 * in `scope`, or `undefined` when offline, suspended, unconfirmed, terminal, or
 * already cancelling. Reserves an exclusive lease before dispatching through
 * the fenced cancel RPC and reconciles via a fresh read after every settlement.
 *
 * Used by `useBackgroundJob`.
 */
export function useCancelBackgroundJob(
  options: Readonly<{
    scope: Readonly<JobScope> | undefined;
    jobId: BackgroundJob.Id | undefined;
    reconcile: () => void;
  }>,
): (() => void) | undefined {
  const { scope, jobId, reconcile } = options;
  useBackgroundJobSessionSubscription();
  const isOnline = useSyncExternalStore(
    _subscribeOnline,
    _isTanstackOnline,
    _isTanstackOnline,
  );
  const platform = scope?.platform;
  const userId = scope?.userId;
  const generation = scope?.generation;
  const mainGeneration =
    scope?.platform === "desktop" ? scope.mainGeneration : undefined;
  const cancelKeys = useMemo(() => {
    const keyInput = { platform, userId, generation, mainGeneration, jobId };
    return BackgroundJobCancelHelpers.makeCancelKeys(keyInput);
  }, [platform, userId, generation, mainGeneration, jobId]);
  const normalizedScope = cancelKeys.scope;
  const normalizedJobId = cancelKeys.jobId;
  const onCancel = useCancelAction({ cancelKeys, reconcile });
  const offer = { scope: normalizedScope, jobId: normalizedJobId, isOnline };
  return BackgroundJobCancelHelpers.canOfferCancel(offer)
    ? onCancel
    : undefined;
}
