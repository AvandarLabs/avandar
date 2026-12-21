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
}): void {
  const { routeDashboardId, routeRef, waitersRef } = options;
  const dispatch = DashboardEditorStateManager.useDispatch();
  const lastDashboardIdRef = useRef<string | undefined>(routeDashboardId);

  useLayoutEffect(() => {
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
  }, [routeDashboardId, dispatch, routeRef, waitersRef]);

  useEffect(() => {
    const waiters = waitersRef.current;
    return () => {
      _settleWaiters({ waiters });
    };
  }, [waitersRef]);
}

function useSettleReceipts(waitersRef: WaitersRef): void {
  const state = DashboardEditorStateManager.useState();

  useEffect(() => {
    const receipts = state.editReceipts ?? {};
    const bufferedIds = new Set(
      (state.pendingEdits ?? []).map((pending) => {
        return makeDashboardEditReceiptKey({
          epoch: pending.epoch,
          pendingId: pending.pendingId,
        });
      }),
    );
    [...waitersRef.current.entries()].forEach(([key, waiter]) => {
      const receipt = receipts[key];
      if (receipt) {
        waitersRef.current.delete(key);
        waiter.settle(receipt.outcome);
        return;
      }
      if (!bufferedIds.has(key)) {
        waitersRef.current.delete(key);
        waiter.settle("stale");
      }
    });
  }, [state.editReceipts, state.pendingEdits, waitersRef]);
}

type CreateWaiterEntryOptions = {
  key: string;
  epoch: number;
  pendingId: string;
  dashboardId: string;
  signal?: AbortSignal;
  onAbortCancel: () => void;
  waitersRef: WaitersRef;
};

function _createWaiterEntry(
  options: CreateWaiterEntryOptions,
): Promise<DashboardEditDeliveryOutcome> {
  const {
    key,
    epoch,
    pendingId,
    dashboardId,
    signal,
    onAbortCancel,
    waitersRef,
  } = options;
  let settled = false;
  let resolvePromise: (outcome: DashboardEditDeliveryOutcome) => void =
    () => {};
  const promise = new Promise<DashboardEditDeliveryOutcome>((resolve) => {
    resolvePromise = resolve;
  });
  const onAbort = (): void => {
    onAbortCancel();
    settle("stale");
  };
  const settle = (outcome: DashboardEditDeliveryOutcome): void => {
    if (settled) {
      return;
    }
    settled = true;
    waitersRef.current.delete(key);
    signal?.removeEventListener("abort", onAbort);
    resolvePromise(outcome);
  };
  waitersRef.current.set(key, {
    epoch,
    pendingId,
    dashboardId,
    promise,
    settle,
  });
  if (signal) {
    signal.addEventListener("abort", onAbort, { once: true });
  }
  return promise;
}

function _isStaleSubmission(options: {
  submitOptions: Readonly<SubmitDashboardEditOptions>;
  route: { dashboardId: string | undefined; epoch: number };
}): boolean {
  const { submitOptions, route } = options;
  return (
    Boolean(submitOptions.signal?.aborted) ||
    !submitOptions.isCurrent() ||
    route.epoch !== submitOptions.epoch ||
    route.dashboardId !== submitOptions.dashboardId
  );
}

function useSubmitDashboardEdit(options: {
  routeRef: RouteRef;
  waitersRef: WaitersRef;
  latestStateRef: React.MutableRefObject<
    ReturnType<typeof DashboardEditorStateManager.useState>
  >;
}): DashboardEditBridge["submit"] {
  const { routeRef, waitersRef, latestStateRef } = options;
  const dispatch = DashboardEditorStateManager.useDispatch();
  return useCallback(
    (
      submitOptions: Readonly<SubmitDashboardEditOptions>,
    ): Promise<DashboardEditDeliveryOutcome> => {
      if (_isStaleSubmission({ submitOptions, route: routeRef.current })) {
        return Promise.resolve("stale");
      }
      const { dashboardId, epoch, pendingId, edit, signal } = submitOptions;
      const key = makeDashboardEditReceiptKey({ epoch, pendingId });
      const existingReceipt = latestStateRef.current.editReceipts?.[key];
      if (existingReceipt) {
        return Promise.resolve(existingReceipt.outcome);
      }
      const existingWaiter = waitersRef.current.get(key);
      if (existingWaiter) {
        return existingWaiter.promise;
      }
      const promise = _createWaiterEntry({
        key,
        epoch,
        pendingId,
        dashboardId,
        signal,
        onAbortCancel: () => {
          dispatch.cancelPendingEdit({ pendingId, dashboardId, epoch });
        },
        waitersRef,
      });
      dispatch.queuePendingEdit({ dashboardId, epoch, pendingId, edit });
      return promise;
    },
    [dispatch, latestStateRef, routeRef, waitersRef],
  );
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
  const waitersRef = useRef<Map<string, WaiterEntry>>(new Map());
  const state = DashboardEditorStateManager.useState();
  const latestStateRef = useRef(state);

  useLayoutEffect(() => {
    latestStateRef.current = state;
  }, [state]);

  useSyncRoute({ routeDashboardId, routeRef, waitersRef });
  useSettleReceipts(waitersRef);
  const submit = useSubmitDashboardEdit({
    routeRef,
    waitersRef,
    latestStateRef,
  });
  const getRoute = useCallback(() => {
    return { ...routeRef.current };
  }, []);
  const getReceipt = useCallback(
    (options: { epoch: number; pendingId: string }) => {
      const key = makeDashboardEditReceiptKey(options);
      return latestStateRef.current.editReceipts?.[key];
    },
    [],
  );

  const bridge = useMemo<DashboardEditBridge>(() => {
    return { getRoute, submit, getReceipt };
  }, [getRoute, submit, getReceipt]);

  return (
    <DashboardEditBridgeContext.Provider value={bridge}>
      {children}
    </DashboardEditBridgeContext.Provider>
  );
}
