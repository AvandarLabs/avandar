import { useMutation } from "@avandar/query-hooks";
import { onlineManager } from "@tanstack/react-query";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from "react";
import { SessionExpiredError } from "$/ServerApiClient";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import {
  BackgroundJobClientError,
  forJobSession,
} from "@/clients/jobs/BackgroundJobClient/BackgroundJobClient";
import { BackgroundJobKeys } from "@/clients/jobs/BackgroundJobClient/BackgroundJobKeys";
import { BackgroundJobProgressMirror } from "@/hooks/jobs/useBackgroundJob/BackgroundJobProgressMirror";
import { BackgroundJobReadExecHelpers } from "@/hooks/jobs/useBackgroundJob/BackgroundJobReadExecHelpers";
import { BackgroundJobPolling } from "@/lib/jobs/BackgroundJobPolling/BackgroundJobPolling";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { WatchedBackgroundJobsStoreScopeHelpers } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStoreScopeHelpers";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobScope } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type {
  CancelLease,
  CancelOutcome,
} from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import type { UseMutationOptions } from "@avandar/query-hooks";
import type { RefObject } from "react";

const JOB_SUB = JobSession.subscribe;
const GET_SESSION = JobSession.getSnapshot;
const WATCH_SUB = WatchedBackgroundJobsStore.subscribe;
const WATCH_VER = WatchedBackgroundJobsStore.getVersion;
const IDLE_CANCEL_KEY = Object.freeze([
  "BackgroundJobClient",
  "idle",
  "cancel",
] as const);

const ONLINE_SUB = (listener: () => void): (() => void) => {
  return onlineManager.subscribe(() => {
    listener();
  });
};
const GET_ONLINE = (): boolean => {
  return onlineManager.isOnline();
};

type CancelTarget = Readonly<{
  scope: JobScope | undefined;
  jobId: BackgroundJob.Id | undefined;
  reconcile: () => void;
}>;

type CancelRefState = {
  mounted: boolean;
  target: CancelTarget;
};

type BuildCancelKeysOptions = Readonly<{
  platform: JobScope["platform"] | undefined;
  userId: string | undefined;
  gen: number | undefined;
  main: number | undefined;
  jobId: BackgroundJob.Id | undefined;
}>;

function _isOnlineNow(): boolean {
  const nav = (globalThis as { navigator?: { onLine?: boolean } }).navigator;
  return nav?.onLine !== false && onlineManager.isOnline();
}

function _buildCancelKeys(options: BuildCancelKeysOptions): {
  normScope: JobScope | undefined;
  normJobId: BackgroundJob.Id | undefined;
  mutationKey: readonly unknown[];
} {
  const { platform, userId, gen, main, jobId } = options;
  const normScope =
    platform && userId !== undefined && gen !== undefined
      ? BackgroundJobKeys.scope(
          platform === "desktop"
            ? { platform, userId, generation: gen, mainGeneration: main ?? 0 }
            : { platform, userId, generation: gen },
        )[1]
      : undefined;
  const normJobId = jobId
    ? BackgroundJobReadExecHelpers.normalizeJobId(jobId)
    : undefined;
  const mutationKey =
    normScope !== undefined && normJobId !== undefined
      ? ([...BackgroundJobKeys.scope(normScope), "cancel", normJobId] as const)
      : IDLE_CANCEL_KEY;
  return { normScope, normJobId, mutationKey };
}

function _isCancelLeaseCurrent(lease: Readonly<CancelLease>): boolean {
  if (!BackgroundJobReadExecHelpers.isTicketCurrent(lease)) {
    return false;
  }
  const watch = WatchedBackgroundJobsStore.get(lease.scope, lease.remoteId);
  return (
    watch !== undefined &&
    watch.status === "active" &&
    watch.incarnation === lease.incarnation &&
    watch.cancellation.status === "pending" &&
    !watch.cancellation.awaitingConfirmation &&
    watch.cancellation.attempt === lease.attempt
  );
}

function _canOfferCancel(options: {
  scope: JobScope | undefined;
  jobId: BackgroundJob.Id | undefined;
  isOnline: boolean;
}): boolean {
  const { scope, jobId, isOnline } = options;
  if (
    scope === undefined ||
    jobId === undefined ||
    !isOnline ||
    !_isOnlineNow() ||
    BackgroundJobReadExecHelpers.captureReadyTicket(scope) === undefined
  ) {
    return false;
  }
  const watch = WatchedBackgroundJobsStore.get(scope, jobId);
  return (
    watch !== undefined &&
    watch.status === "active" &&
    watch.owner !== undefined &&
    watch.lastRow !== undefined &&
    BackgroundJobPolling.isActive(watch.lastRow) &&
    !watch.hasTransientReadFailure &&
    watch.cancellation.status === "idle" &&
    !watch.cancellation.awaitingConfirmation
  );
}

function _classifyCancelError(
  caught: unknown,
): CancelOutcome | "session_expired" {
  if (caught instanceof SessionExpiredError) {
    return "session_expired";
  }
  if (caught instanceof BackgroundJobClientError) {
    if (caught.kind === "cancel_not_allowed") {
      return "refused";
    }
    if (caught.kind === "stale" || caught.kind === "unavailable") {
      return caught.kind;
    }
  }
  return "transient";
}

async function _executeCancelMutation(lease: CancelLease): Promise<void> {
  if (!_isOnlineNow()) {
    throw new BackgroundJobClientError("unavailable");
  }
  if (!_isCancelLeaseCurrent(lease)) {
    throw new BackgroundJobClientError("stale");
  }
  await forJobSession(lease).cancel({ jobId: lease.remoteId });
}

function _matchesScopeAndJobId(options: {
  target: CancelTarget;
  scope: Readonly<JobScope>;
  jobId: BackgroundJob.Id;
}): boolean {
  const { target, scope, jobId } = options;
  if (target.scope === undefined || target.jobId === undefined) {
    return false;
  }
  return (
    WatchedBackgroundJobsStoreScopeHelpers.isSameScope({
      first: target.scope,
      second: scope,
    }) &&
    BackgroundJobReadExecHelpers.normalizeJobId(target.jobId) ===
      BackgroundJobReadExecHelpers.normalizeJobId(jobId)
  );
}

function _settleAndReconcile(options: {
  lease: CancelLease;
  outcome: CancelOutcome;
  refState: CancelRefState;
}): void {
  const { lease, outcome, refState } = options;
  if (!refState.mounted || !_isCancelLeaseCurrent(lease)) {
    return;
  }
  WatchedBackgroundJobsStore.settleCancel(lease, outcome);
  BackgroundJobProgressMirror.syncCancelState({
    scope: lease.scope,
    jobId: lease.remoteId,
  });
  if (
    _matchesScopeAndJobId({
      target: refState.target,
      scope: lease.scope,
      jobId: lease.remoteId,
    })
  ) {
    refState.target.reconcile();
  }
}

function _onCancelError(options: {
  caught: unknown;
  lease: CancelLease;
  refState: CancelRefState;
}): void {
  const { caught, lease, refState } = options;
  if (!refState.mounted || !_isCancelLeaseCurrent(lease)) {
    return;
  }
  const classified = _classifyCancelError(caught);
  if (classified === "session_expired") {
    JobSession.suspend(lease);
    return;
  }
  _settleAndReconcile({ lease, outcome: classified, refState });
}

function _buildMutationOptions(options: {
  mutationKey: readonly unknown[];
  stateRef: RefObject<CancelRefState>;
}): UseMutationOptions<void, CancelLease, unknown> {
  const { mutationKey, stateRef } = options;
  return {
    mutationKey,
    mutationFn: _executeCancelMutation,
    retry: 0,
    networkMode: "always",
    onSuccess: (_data, lease) => {
      _settleAndReconcile({
        lease,
        outcome: "accepted",
        refState: stateRef.current,
      });
    },
    onError: (caught, lease) => {
      _onCancelError({ caught, lease, refState: stateRef.current });
    },
  };
}

function _triggerCancel(options: {
  scope: JobScope | undefined;
  jobId: BackgroundJob.Id | undefined;
  stateRef: RefObject<CancelRefState>;
  mutate: (lease: CancelLease) => void;
}): void {
  const { scope, jobId, stateRef, mutate } = options;
  const currentRef = stateRef.current;
  if (
    scope === undefined ||
    jobId === undefined ||
    !currentRef.mounted ||
    !_matchesScopeAndJobId({ target: currentRef.target, scope, jobId }) ||
    !_isOnlineNow()
  ) {
    return;
  }
  const lease = WatchedBackgroundJobsStore.beginCancel(scope, jobId);
  if (lease === undefined) {
    return;
  }
  BackgroundJobProgressMirror.syncCancelState({
    scope: lease.scope,
    jobId: lease.remoteId,
  });
  mutate(lease);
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
  const isOnline = useSyncExternalStore(ONLINE_SUB, GET_ONLINE, GET_ONLINE);
  const platform = scope?.platform;
  const userId = scope?.userId;
  const gen = scope?.generation;
  const main = scope?.platform === "desktop" ? scope.mainGeneration : undefined;
  const { normScope, normJobId, mutationKey: key } = useMemo(() => {
    return _buildCancelKeys({ platform, userId, gen, main, jobId });
  }, [platform, userId, gen, main, jobId]);
  const target = { scope: normScope, jobId: normJobId, reconcile };
  const stateRef = useRef<CancelRefState>({ mounted: true, target });
  useEffect(() => {
    stateRef.current = {
      mounted: true,
      target: { scope: normScope, jobId: normJobId, reconcile },
    };
    return () => {
      stateRef.current.mounted = false;
    };
  }, [normScope, normJobId, reconcile]);
  const [mutate] = useMutation(
    _buildMutationOptions({ mutationKey: key, stateRef }),
  );
  const onCancel = useCallback((): void => {
    _triggerCancel({ scope: normScope, jobId: normJobId, stateRef, mutate });
  }, [normScope, normJobId, mutate]);
  const canCancel = _canOfferCancel({
    scope: normScope,
    jobId: normJobId,
    isOnline,
  });
  return canCancel ? onCancel : undefined;
}
