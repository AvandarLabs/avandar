import { onlineManager } from "@tanstack/react-query";
import { isNavigatorOnline } from "$/platform/isNavigatorOnline";
import { SessionExpiredError } from "$/ServerApiClient";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { forJobSession } from "@/clients/jobs/BackgroundJobClient/BackgroundJobClient";
import { BackgroundJobClientError } from "@/clients/jobs/BackgroundJobClient/BackgroundJobClientError";
import { BackgroundJobKeys } from "@/clients/jobs/BackgroundJobClient/BackgroundJobKeys";
import { BackgroundJobProgressMirror } from "@/hooks/jobs/useBackgroundJob/BackgroundJobProgressMirror";
import { BackgroundJobReadExecHelpers } from "@/hooks/jobs/useBackgroundJob/BackgroundJobReadExecHelpers";
import { logSafeBackgroundJobFailure } from "@/hooks/jobs/useBackgroundJob/logSafeBackgroundJobFailure";
import { BackgroundJobPolling } from "@/lib/jobs/BackgroundJobPolling/BackgroundJobPolling";
import { UploadsInProgress } from "@/lib/offline/UploadsInProgress/UploadsInProgress";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { WatchedBackgroundJobsStoreScopeHelpers } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStoreScopeHelpers";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobScope } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type { BackgroundJobScopeInput } from "@/hooks/jobs/useBackgroundJob/BackgroundJobReadExecHelpers";
import type {
  CancelLease,
  CancelOutcome,
} from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import type {
  UseMutateFunction,
  UseMutationOptions,
} from "@avandar/query-hooks";
import type { RefObject } from "react";

const IDLE_CANCEL_KEY = Object.freeze([
  "BackgroundJobClient",
  "idle",
  "cancel",
] as const);

/** Per-target lifecycle tracking active mount state and in-flight lease. */
export type CancelLifecycle = {
  active: boolean;
  scope: JobScope | undefined;
  jobId: BackgroundJob.Id | undefined;
  activeLease: CancelLease | undefined;
  activeController: AbortController | undefined;
};

/** Variables passed into the cancel `useMutation` setter and handlers. */
export type CancelMutationVariables = Readonly<{
  lease: CancelLease;
  lifecycle: CancelLifecycle;
  controller: AbortController;
}>;

/** Inputs for deriving canonical scope, job ID, and cancel mutation key. */
export type MakeCancelKeysOptions = BackgroundJobScopeInput & {
  jobId: BackgroundJob.Id | undefined;
};

function _isOnlineNow(): boolean {
  return isNavigatorOnline() && onlineManager.isOnline();
}

function _createLifecycle(options: {
  scope: JobScope | undefined;
  jobId: BackgroundJob.Id | undefined;
}): CancelLifecycle {
  return {
    active: true,
    scope: options.scope,
    jobId: options.jobId,
    activeLease: undefined,
    activeController: undefined,
  };
}

function _makeCancelKeys(options: Readonly<MakeCancelKeysOptions>): {
  scope: JobScope | undefined;
  jobId: BackgroundJob.Id | undefined;
  mutationKey: readonly unknown[];
} {
  const scope = BackgroundJobReadExecHelpers.normalizeScope(options);
  const jobId = options.jobId
    ? BackgroundJobReadExecHelpers.normalizeJobId(options.jobId)
    : undefined;
  const mutationKey =
    scope !== undefined && jobId !== undefined
      ? ([...BackgroundJobKeys.scope(scope), "cancel", jobId] as const)
      : IDLE_CANCEL_KEY;
  return { scope, jobId, mutationKey };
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
    !_isOnlineNow()
  ) {
    return false;
  }
  const ticket = BackgroundJobReadExecHelpers.captureReadyTicket(scope);
  if (ticket === undefined) {
    return false;
  }
  const watch = WatchedBackgroundJobsStore.get(scope, jobId);
  return (
    watch !== undefined &&
    watch.status === "active" &&
    watch.owner !== undefined &&
    watch.lastRow !== undefined &&
    watch.confirmedRevision === ticket.revision &&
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

async function _executeCancelMutation(
  variables: CancelMutationVariables,
): Promise<void> {
  const { lease, lifecycle, controller } = variables;
  const abortIfStale = () => {
    if (
      !controller.signal.aborted &&
      (!lifecycle.active || !_isCancelLeaseCurrent(lease))
    ) {
      controller.abort();
    }
  };
  const unsubWatch = WatchedBackgroundJobsStore.subscribe(abortIfStale);
  const unsubSession = JobSession.subscribe(abortIfStale, { passive: true });
  try {
    abortIfStale();
    if (
      controller.signal.aborted ||
      !lifecycle.active ||
      !_isCancelLeaseCurrent(lease)
    ) {
      throw new BackgroundJobClientError("stale");
    }
    if (!_isOnlineNow()) {
      throw new BackgroundJobClientError("unavailable");
    }
    await forJobSession(lease, controller.signal).cancel({
      jobId: lease.remoteId,
    });
  } finally {
    unsubWatch();
    unsubSession();
  }
}

function _matchesScopeAndJobId(options: {
  lifecycle: CancelLifecycle;
  scope: Readonly<JobScope>;
  jobId: BackgroundJob.Id;
}): boolean {
  const { lifecycle, scope, jobId } = options;
  if (lifecycle.scope === undefined || lifecycle.jobId === undefined) {
    return false;
  }
  return (
    WatchedBackgroundJobsStoreScopeHelpers.isSameScope({
      first: lifecycle.scope,
      second: scope,
    }) &&
    BackgroundJobReadExecHelpers.normalizeJobId(lifecycle.jobId) ===
      BackgroundJobReadExecHelpers.normalizeJobId(jobId)
  );
}

function _clearActiveLease(options: {
  lifecycle: CancelLifecycle;
  lease: Readonly<CancelLease>;
  controller: AbortController;
}): void {
  const { lifecycle, lease, controller } = options;
  if (lifecycle.activeLease === lease) {
    lifecycle.activeLease = undefined;
  }
  if (lifecycle.activeController === controller) {
    lifecycle.activeController = undefined;
  }
}

function _settleAndReconcile(options: {
  variables: CancelMutationVariables;
  outcome: CancelOutcome;
  reconcileRef: RefObject<() => void>;
}): void {
  const { variables, outcome, reconcileRef } = options;
  const { lease, lifecycle, controller } = variables;
  _clearActiveLease({ lifecycle, lease, controller });
  if (
    !lifecycle.active ||
    controller.signal.aborted ||
    !_isCancelLeaseCurrent(lease)
  ) {
    return;
  }
  WatchedBackgroundJobsStore.settleCancel(lease, outcome);
  BackgroundJobProgressMirror.syncCancelState({
    scope: lease.scope,
    jobId: lease.remoteId,
  });
  reconcileRef.current();
}

function _onCancelError(options: {
  caught: unknown;
  variables: CancelMutationVariables;
  reconcileRef: RefObject<() => void>;
}): void {
  const { caught, variables, reconcileRef } = options;
  const { lease, lifecycle, controller } = variables;
  _clearActiveLease({ lifecycle, lease, controller });
  if (
    !lifecycle.active ||
    controller.signal.aborted ||
    !_isCancelLeaseCurrent(lease)
  ) {
    return;
  }
  const classified = _classifyCancelError(caught);
  if (classified === "session_expired") {
    JobSession.suspend(lease);
    return;
  }
  if (classified !== "stale") {
    logSafeBackgroundJobFailure({
      caught,
      devMsg: "Cancelling a background job failed",
    });
  }
  WatchedBackgroundJobsStore.settleCancel(lease, classified);
  BackgroundJobProgressMirror.syncCancelState({
    scope: lease.scope,
    jobId: lease.remoteId,
  });
  reconcileRef.current();
}

function _makeCancelMutationOptions(options: {
  mutationKey: readonly unknown[];
  reconcileRef: RefObject<() => void>;
}): UseMutationOptions<void, CancelMutationVariables, unknown> {
  const { mutationKey, reconcileRef } = options;
  return {
    mutationKey,
    mutationFn: _executeCancelMutation,
    retry: 0,
    networkMode: "always",
    onSuccess: (_data, variables) => {
      _settleAndReconcile({ variables, outcome: "accepted", reconcileRef });
    },
    onError: (caught, variables) => {
      _onCancelError({ caught, variables, reconcileRef });
    },
  };
}

function _triggerCancel(options: {
  scope: JobScope | undefined;
  jobId: BackgroundJob.Id | undefined;
  lifecycleRef: RefObject<CancelLifecycle | undefined>;
  mutate: UseMutateFunction<void, CancelMutationVariables, unknown>;
}): void {
  const { scope, jobId, lifecycleRef, mutate } = options;
  const lifecycle = lifecycleRef.current;
  if (
    scope === undefined ||
    jobId === undefined ||
    !lifecycle?.active ||
    !_matchesScopeAndJobId({ lifecycle, scope, jobId }) ||
    !_isOnlineNow()
  ) {
    return;
  }
  const lease = WatchedBackgroundJobsStore.beginCancel(scope, jobId);
  if (lease === undefined) {
    return;
  }
  const controller = new AbortController();
  lifecycle.activeLease = lease;
  lifecycle.activeController = controller;
  BackgroundJobProgressMirror.syncCancelState({
    scope: lease.scope,
    jobId: lease.remoteId,
  });
  const variables = { lease, lifecycle, controller };
  if (scope.platform === "web") {
    // React Query starts mutationFn asynchronously. Cover the click itself
    // as well as the bounded request, without waiting for the next poll.
    void UploadsInProgress.track(mutate.async(variables));
  } else {
    mutate(variables);
  }
}

/**
 * Key derivation, gating, fenced mutation assembly, and lifecycle-guarded
 * dispatch helpers used exclusively by `useCancelBackgroundJob`.
 */
export const BackgroundJobCancelHelpers = {
  /** Creates a fresh per-target cancellation lifecycle container. */
  createLifecycle: _createLifecycle,
  /** Derives canonical scope, normalized job ID, and cancel mutation key. */
  makeCancelKeys: _makeCancelKeys,
  /** Reports whether cancel can be offered for `(scope, jobId)` right now. */
  canOfferCancel: _canOfferCancel,
  /** Builds fenced `useMutation` options with explicit hook-level handlers. */
  makeCancelMutationOptions: _makeCancelMutationOptions,
  /** Reserves a lease and dispatches cancel when lifecycle and target match. */
  triggerCancel: _triggerCancel,
};
