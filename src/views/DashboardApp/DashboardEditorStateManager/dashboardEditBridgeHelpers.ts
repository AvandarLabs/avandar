import type {
  DashboardEditDeliveryOutcome,
  SubmitDashboardEditOptions,
} from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridgeContext";
import type { DashboardEditorStateManager } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";

/** Mutable route snapshot tracked by `DashboardEditBridge`. */
export type BridgeRouteRef = React.MutableRefObject<{
  dashboardId: string | undefined;
  epoch: number;
}>;

/** Pending promise entry tracked by `DashboardEditBridge`. */
export type BridgeWaiterEntry = {
  readonly epoch: number;
  readonly pendingId: string;
  readonly dashboardId: string;
  readonly isCurrent: () => boolean;
  readonly signal?: AbortSignal;
  readonly cancel: () => void;
  readonly promise: Promise<DashboardEditDeliveryOutcome>;
  readonly settle: (outcome: DashboardEditDeliveryOutcome) => void;
};

/** Mutable map of active waiter promises. */
export type BridgeWaitersRef = React.MutableRefObject<
  Map<string, BridgeWaiterEntry>
>;

/** Mutable map of staged edits awaiting activation/validation. */
export type BridgeStagedRef = React.MutableRefObject<
  Map<string, Readonly<SubmitDashboardEditOptions>>
>;

/** Settles matching waiter entries as `"stale"` and removes them. */
export function settleBridgeWaiters(options: {
  waiters: Map<string, BridgeWaiterEntry>;
  predicate?: (waiter: BridgeWaiterEntry) => boolean;
}): void {
  const { waiters, predicate } = options;
  [...waiters.entries()].forEach(([key, waiter]) => {
    if (!predicate || predicate(waiter)) {
      waiters.delete(key);
      waiter.settle("stale");
    }
  });
}

/** True when a submission or staged edit is no longer valid for delivery. */
export function isBridgeSubmissionStale(options: {
  submitOptions: Readonly<SubmitDashboardEditOptions>;
  route: { dashboardId: string | undefined; epoch: number };
  mounted: boolean;
}): boolean {
  const { submitOptions, route, mounted } = options;
  return (
    !mounted ||
    Boolean(submitOptions.signal?.aborted) ||
    !submitOptions.isCurrent() ||
    route.epoch !== submitOptions.epoch ||
    route.dashboardId !== submitOptions.dashboardId
  );
}

type ResolveExistingOrStaleSubmissionOptions = {
  submitOptions: Readonly<SubmitDashboardEditOptions>;
  route: { dashboardId: string | undefined; epoch: number };
  mounted: boolean;
  latestState: ReturnType<typeof DashboardEditorStateManager.useState>;
  waiters: Map<string, BridgeWaiterEntry>;
  key: string;
};

/** Returns an immediate outcome or existing waiter promise if already known. */
export function resolveExistingOrStaleSubmission(
  options: ResolveExistingOrStaleSubmissionOptions,
): Promise<DashboardEditDeliveryOutcome> | undefined {
  if (
    isBridgeSubmissionStale({
      submitOptions: options.submitOptions,
      route: options.route,
      mounted: options.mounted,
    })
  ) {
    return Promise.resolve("stale");
  }
  const existing = options.latestState.editReceipts?.[options.key];
  if (existing) {
    return Promise.resolve(existing.outcome);
  }
  return options.waiters.get(options.key)?.promise;
}

type CreateBridgeWaiterEntryOptions = {
  key: string;
  epoch: number;
  pendingId: string;
  dashboardId: string;
  isCurrent: () => boolean;
  signal?: AbortSignal;
  onAbortCancel: () => void;
  waitersRef: BridgeWaitersRef;
};

/** Registers one abort-aware waiter entry and returns its promise. */
export function createBridgeWaiterEntry(
  options: CreateBridgeWaiterEntryOptions,
): Promise<DashboardEditDeliveryOutcome> {
  const { key, epoch, pendingId, dashboardId, isCurrent, signal } = options;
  let settled = false;
  let resolvePromise: (
    outcome: DashboardEditDeliveryOutcome,
  ) => void = () => {};
  const promise = new Promise<DashboardEditDeliveryOutcome>((resolve) => {
    resolvePromise = resolve;
  });
  const onAbort = (): void => {
    options.onAbortCancel();
    settle("stale");
  };
  const settle = (outcome: DashboardEditDeliveryOutcome): void => {
    if (settled) {
      return;
    }
    settled = true;
    options.waitersRef.current.delete(key);
    signal?.removeEventListener("abort", onAbort);
    resolvePromise(outcome);
  };
  options.waitersRef.current.set(key, {
    epoch,
    pendingId,
    dashboardId,
    isCurrent,
    signal,
    cancel: options.onAbortCancel,
    promise,
    settle,
  });
  signal?.addEventListener("abort", onAbort, { once: true });
  return promise;
}

type FlushStagedEditsForActiveOptions = {
  activeDashboardId: string;
  stagedRef: BridgeStagedRef;
  waitersRef: BridgeWaitersRef;
  routeRef: BridgeRouteRef;
  mountedRef: React.MutableRefObject<boolean>;
  dispatch: ReturnType<typeof DashboardEditorStateManager.useDispatch>;
};

/** Flushes staged edits for the newly active dashboard after revalidating. */
export function flushStagedEditsForActive(
  options: FlushStagedEditsForActiveOptions,
): void {
  const {
    activeDashboardId,
    stagedRef,
    waitersRef,
    routeRef,
    mountedRef,
    dispatch,
  } = options;
  [...stagedRef.current.entries()].forEach(([key, staged]) => {
    if (staged.dashboardId !== activeDashboardId) {
      return;
    }
    stagedRef.current.delete(key);
    if (
      isBridgeSubmissionStale({
        submitOptions: staged,
        route: routeRef.current,
        mounted: mountedRef.current,
      })
    ) {
      waitersRef.current.get(key)?.settle("stale");
      return;
    }
    dispatch.queuePendingEdit({
      dashboardId: staged.dashboardId,
      epoch: staged.epoch,
      pendingId: staged.pendingId,
      edit: staged.edit,
    });
  });
}
