import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";
import {
  DashboardEditBridgeContext,
  getEditorDashboardIdFromPathname,
  type DashboardEditBridge,
  type DashboardEditDeliveryOutcome,
  type SubmitDashboardEditOptions,
} from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridgeContext";
import {
  DashboardEditorStateManager,
  makeDashboardEditReceiptKey,
} from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import type { ReactElement, ReactNode } from "react";

type RouteRef = React.MutableRefObject<{
  dashboardId: string | undefined;
  epoch: number;
}>;

type WaiterEntry = {
  readonly epoch: number;
  readonly pendingId: string;
  readonly dashboardId: string;
  readonly isCurrent: () => boolean;
  readonly cancel: () => void;
  readonly promise: Promise<DashboardEditDeliveryOutcome>;
  readonly settle: (outcome: DashboardEditDeliveryOutcome) => void;
};

type WaitersRef = React.MutableRefObject<Map<string, WaiterEntry>>;

type Props = {
  pathname: string;
  children: ReactNode;
};

function _settleWaiters(options: {
  waiters: Map<string, WaiterEntry>;
  predicate?: (waiter: WaiterEntry) => boolean;
}): void {
  const { waiters, predicate } = options;
  [...waiters.entries()].forEach(([key, waiter]) => {
    if (!predicate || predicate(waiter)) {
      waiters.delete(key);
      waiter.settle("stale");
    }
  });
}

function useSyncRoute(options: {
  routeDashboardId: string | undefined;
  routeRef: RouteRef;
  waitersRef: WaitersRef;
  mountedRef: React.MutableRefObject<boolean>;
}): void {
  const { routeDashboardId, routeRef, waitersRef, mountedRef } = options;
  const dispatch = DashboardEditorStateManager.useDispatch();
  const lastDashboardIdRef = useRef<string | undefined>(routeDashboardId);

  useLayoutEffect(() => {
    mountedRef.current = true;
    if (lastDashboardIdRef.current !== routeDashboardId) {
      lastDashboardIdRef.current = routeDashboardId;
      const nextEpoch = routeRef.current.epoch + 1;
      routeRef.current = { dashboardId: routeDashboardId, epoch: nextEpoch };
      _settleWaiters({
        waiters: waitersRef.current,
        predicate: (waiter) => {
          return waiter.epoch !== nextEpoch;
        },
      });
    }
    dispatch.setEditorRoute({
      dashboardId: routeRef.current.dashboardId,
      epoch: routeRef.current.epoch,
    });
  }, [routeDashboardId, dispatch, routeRef, waitersRef, mountedRef]);

  useEffect(() => {
    mountedRef.current = true;
    const waiters = waitersRef.current;
    return () => {
      mountedRef.current = false;
      _settleWaiters({ waiters });
    };
  }, [waitersRef, mountedRef]);
}

function useSettleReceipts(waitersRef: WaitersRef): void {
  const state = DashboardEditorStateManager.useState();

  useLayoutEffect(() => {
    if (waitersRef.current.size === 0) {
      return;
    }
    const receipts = state.editReceipts ?? {};
    [...waitersRef.current.entries()].forEach(([key, waiter]) => {
      const receipt = receipts[key];
      if (receipt) {
        waitersRef.current.delete(key);
        waiter.settle(receipt.outcome);
        return;
      }
      if (!waiter.isCurrent()) {
        waiter.cancel();
        waiter.settle("stale");
      }
    });
  });
}

type CreateWaiterEntryOptions = {
  key: string;
  epoch: number;
  pendingId: string;
  dashboardId: string;
  isCurrent: () => boolean;
  signal?: AbortSignal;
  onAbortCancel: () => void;
  waitersRef: WaitersRef;
};

function _createWaiterEntry(
  options: CreateWaiterEntryOptions,
): Promise<DashboardEditDeliveryOutcome> {
  const { key, epoch, pendingId, dashboardId, isCurrent, signal } = options;
  let settled = false;
  let resolvePromise: (outcome: DashboardEditDeliveryOutcome) => void =
    () => {};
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
    cancel: options.onAbortCancel,
    promise,
    settle,
  });
  signal?.addEventListener("abort", onAbort, { once: true });
  return promise;
}

function _isStaleSubmission(options: {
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

type ResolveExistingOrStaleOptions = {
  submitOptions: Readonly<SubmitDashboardEditOptions>;
  route: { dashboardId: string | undefined; epoch: number };
  mounted: boolean;
  latestState: ReturnType<typeof DashboardEditorStateManager.useState>;
  waiters: Map<string, WaiterEntry>;
  key: string;
};

function _resolveExistingOrStale(
  options: ResolveExistingOrStaleOptions,
): Promise<DashboardEditDeliveryOutcome> | undefined {
  if (
    _isStaleSubmission({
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

function useSubmitDashboardEdit(options: {
  routeRef: RouteRef;
  waitersRef: WaitersRef;
  mountedRef: React.MutableRefObject<boolean>;
  latestStateRef: React.MutableRefObject<
    ReturnType<typeof DashboardEditorStateManager.useState>
  >;
}): DashboardEditBridge["submit"] {
  const { routeRef, waitersRef, mountedRef, latestStateRef } = options;
  const dispatch = DashboardEditorStateManager.useDispatch();
  return useCallback(
    (submitOptions: Readonly<SubmitDashboardEditOptions>) => {
      const { dashboardId, epoch, pendingId, edit, signal, isCurrent } =
        submitOptions;
      const key = makeDashboardEditReceiptKey({ epoch, pendingId });
      const early = _resolveExistingOrStale({
        submitOptions,
        route: routeRef.current,
        mounted: mountedRef.current,
        latestState: latestStateRef.current,
        waiters: waitersRef.current,
        key,
      });
      if (early) {
        return early;
      }
      const onAbortCancel = () => {
        dispatch.cancelPendingEdit({ pendingId, dashboardId, epoch });
      };
      const promise = _createWaiterEntry({
        key,
        epoch,
        pendingId,
        dashboardId,
        isCurrent,
        signal,
        onAbortCancel,
        waitersRef,
      });
      dispatch.queuePendingEdit({ dashboardId, epoch, pendingId, edit });
      return promise;
    },
    [dispatch, latestStateRef, mountedRef, routeRef, waitersRef],
  );
}

function useBridgeReaders(options: {
  routeRef: RouteRef;
  mountedRef: React.MutableRefObject<boolean>;
  latestStateRef: React.MutableRefObject<
    ReturnType<typeof DashboardEditorStateManager.useState>
  >;
}) {
  const { routeRef, mountedRef, latestStateRef } = options;
  const claimedAnalyticsRef = useRef<Set<string>>(new Set());
  const getRoute = useCallback(() => {
    return mountedRef.current
      ? { ...routeRef.current }
      : { dashboardId: undefined, epoch: routeRef.current.epoch };
  }, [mountedRef, routeRef]);
  const getReceipt = useCallback(
    (keyOptions: { epoch: number; pendingId: string }) => {
      const key = makeDashboardEditReceiptKey(keyOptions);
      return latestStateRef.current.editReceipts?.[key];
    },
    [latestStateRef],
  );
  const claimAnalytics = useCallback(
    (keyOptions: { epoch: number; pendingId: string }) => {
      const key = makeDashboardEditReceiptKey(keyOptions);
      if (claimedAnalyticsRef.current.has(key)) {
        return false;
      }
      claimedAnalyticsRef.current.add(key);
      return true;
    },
    [],
  );
  const isDirty = useCallback(() => {
    return latestStateRef.current.hasUnsavedChanges;
  }, [latestStateRef]);
  return { getRoute, getReceipt, claimAnalytics, isDirty };
}

/**
 * Provides route-epoch tracking and promise-settled edit delivery inside
 * `DashboardEditorStateManager.Provider`.
 */
export function DashboardEditBridge({
  pathname,
  children,
}: Readonly<Props>): ReactElement {
  const routeDashboardId = getEditorDashboardIdFromPathname(pathname);
  const routeRef = useRef<{ dashboardId: string | undefined; epoch: number }>({
    dashboardId: routeDashboardId,
    epoch: 1,
  });
  const mountedRef = useRef(true);
  const waitersRef = useRef<Map<string, WaiterEntry>>(new Map());
  const state = DashboardEditorStateManager.useState();
  const latestStateRef = useRef(state);

  useLayoutEffect(() => {
    latestStateRef.current = state;
  }, [state]);

  useSyncRoute({ routeDashboardId, routeRef, waitersRef, mountedRef });
  useSettleReceipts(waitersRef);
  const submit = useSubmitDashboardEdit({
    routeRef,
    waitersRef,
    mountedRef,
    latestStateRef,
  });
  const { getRoute, getReceipt, claimAnalytics, isDirty } = useBridgeReaders({
    routeRef,
    mountedRef,
    latestStateRef,
  });

  const bridge = useMemo<DashboardEditBridge>(() => {
    return { getRoute, submit, getReceipt, claimAnalytics, isDirty };
  }, [getRoute, submit, getReceipt, claimAnalytics, isDirty]);

  return (
    <DashboardEditBridgeContext.Provider value={bridge}>
      {children}
    </DashboardEditBridgeContext.Provider>
  );
}
