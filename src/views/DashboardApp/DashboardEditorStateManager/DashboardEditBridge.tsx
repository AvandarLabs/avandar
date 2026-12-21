import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  createBridgeWaiterEntry,
  flushStagedEditsForActive,
  resolveExistingOrStaleSubmission,
  settleBridgeWaiters,
  type BridgeRouteRef,
  type BridgeStagedRef,
  type BridgeWaitersRef,
} from "@/views/DashboardApp/DashboardEditorStateManager/dashboardEditBridgeHelpers";
import {
  DashboardEditBridgeContext,
  getEditorDashboardIdFromPathname,
  type DashboardEditBridge,
  type SubmitDashboardEditOptions,
} from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridgeContext";
import {
  DashboardEditorStateManager,
  makeDashboardEditReceiptKey,
} from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import type { ReactElement, ReactNode } from "react";

type Props = {
  pathname: string;
  children: ReactNode;
};

type BridgeRefs = {
  routeRef: BridgeRouteRef;
  mountedRef: React.MutableRefObject<boolean>;
  waitersRef: BridgeWaitersRef;
  stagedRef: BridgeStagedRef;
  claimedAnalyticsRef: React.MutableRefObject<Set<string>>;
  latestStateRef: React.MutableRefObject<
    ReturnType<typeof DashboardEditorStateManager.useState>
  >;
};

function useBridgeRefs(routeDashboardId: string | undefined): BridgeRefs {
  const routeRef = useRef<{ dashboardId: string | undefined; epoch: number }>({
    dashboardId: routeDashboardId,
    epoch: 1,
  });
  const mountedRef = useRef(true);
  const waitersRef = useRef(new Map());
  const stagedRef = useRef(new Map());
  const claimedAnalyticsRef = useRef<Set<string>>(new Set());
  const state = DashboardEditorStateManager.useState();
  const latestStateRef = useRef(state);
  useLayoutEffect(() => {
    latestStateRef.current = state;
  }, [state]);
  return useMemo(() => {
    return {
      routeRef,
      mountedRef,
      waitersRef,
      stagedRef,
      claimedAnalyticsRef,
      latestStateRef,
    };
  }, []);
}

function useSyncRoute(options: {
  routeDashboardId: string | undefined;
  refs: BridgeRefs;
}): void {
  const { routeDashboardId, refs } = options;
  const dispatch = DashboardEditorStateManager.useDispatch();
  const lastDashboardIdRef = useRef<string | undefined>(routeDashboardId);

  useLayoutEffect(() => {
    refs.mountedRef.current = true;
    if (lastDashboardIdRef.current !== routeDashboardId) {
      lastDashboardIdRef.current = routeDashboardId;
      const nextEpoch = refs.routeRef.current.epoch + 1;
      refs.routeRef.current = {
        dashboardId: routeDashboardId,
        epoch: nextEpoch,
      };
      refs.claimedAnalyticsRef.current.clear();
      refs.stagedRef.current.clear();
      settleBridgeWaiters({
        waiters: refs.waitersRef.current,
        predicate: (waiter) => {
          return waiter.epoch !== nextEpoch;
        },
      });
    }
    dispatch.setEditorRoute({
      dashboardId: refs.routeRef.current.dashboardId,
      epoch: refs.routeRef.current.epoch,
    });
  }, [routeDashboardId, dispatch, refs]);

  useEffect(() => {
    const mountedRef = refs.mountedRef;
    mountedRef.current = true;
    const waiters = refs.waitersRef.current;
    const staged = refs.stagedRef.current;
    return () => {
      mountedRef.current = false;
      staged.clear();
      settleBridgeWaiters({ waiters });
    };
  }, [refs]);
}

function useSettleReceipts(refs: BridgeRefs): void {
  const state = DashboardEditorStateManager.useState();
  const dispatch = DashboardEditorStateManager.useDispatch();

  useLayoutEffect(() => {
    if (
      refs.stagedRef.current.size > 0 &&
      state.editorData &&
      state.activeDashboardId
    ) {
      flushStagedEditsForActive({
        activeDashboardId: state.activeDashboardId,
        stagedRef: refs.stagedRef,
        waitersRef: refs.waitersRef,
        routeRef: refs.routeRef,
        mountedRef: refs.mountedRef,
        dispatch,
      });
    }
    if (refs.waitersRef.current.size === 0) {
      return;
    }
    const receipts = state.editReceipts ?? {};
    [...refs.waitersRef.current.entries()].forEach(([key, waiter]) => {
      const receipt = receipts[key];
      if (receipt) {
        refs.waitersRef.current.delete(key);
        waiter.settle(receipt.outcome);
        return;
      }
      if (!waiter.isCurrent()) {
        refs.stagedRef.current.delete(key);
        waiter.cancel();
        waiter.settle("stale");
      }
    });
  });
}

function useSubmitDashboardEdit(options: {
  refs: BridgeRefs;
  bumpStageTick: () => void;
}): DashboardEditBridge["submit"] {
  const { refs, bumpStageTick } = options;
  const dispatch = DashboardEditorStateManager.useDispatch();
  return useCallback(
    (submitOptions: Readonly<SubmitDashboardEditOptions>) => {
      const { dashboardId, epoch, pendingId, signal, isCurrent } =
        submitOptions;
      const key = makeDashboardEditReceiptKey({ epoch, pendingId });
      const early = resolveExistingOrStaleSubmission({
        submitOptions,
        route: refs.routeRef.current,
        mounted: refs.mountedRef.current,
        latestState: refs.latestStateRef.current,
        waiters: refs.waitersRef.current,
        key,
      });
      if (early) {
        return early;
      }
      const promise = createBridgeWaiterEntry({
        key,
        epoch,
        pendingId,
        dashboardId,
        isCurrent,
        signal,
        onAbortCancel: () => {
          refs.stagedRef.current.delete(key);
          dispatch.cancelPendingEdit({ pendingId, dashboardId, epoch });
        },
        waitersRef: refs.waitersRef,
      });
      refs.stagedRef.current.set(key, submitOptions);
      const latest = refs.latestStateRef.current;
      if (latest.activeDashboardId === dashboardId && latest.editorData) {
        bumpStageTick();
      }
      return promise;
    },
    [dispatch, refs, bumpStageTick],
  );
}

function useBridgeReaders(refs: BridgeRefs) {
  const getRoute = useCallback(() => {
    return refs.mountedRef.current
      ? { ...refs.routeRef.current }
      : { dashboardId: undefined, epoch: refs.routeRef.current.epoch };
  }, [refs]);
  const getReceipt = useCallback(
    (keyOptions: { epoch: number; pendingId: string }) => {
      const key = makeDashboardEditReceiptKey(keyOptions);
      return refs.latestStateRef.current.editReceipts?.[key];
    },
    [refs],
  );
  const claimAnalytics = useCallback(
    (keyOptions: { epoch: number; pendingId: string }) => {
      const key = makeDashboardEditReceiptKey(keyOptions);
      if (refs.claimedAnalyticsRef.current.has(key)) {
        return false;
      }
      refs.claimedAnalyticsRef.current.add(key);
      return true;
    },
    [refs],
  );
  const isDirty = useCallback(() => {
    return refs.latestStateRef.current.hasUnsavedChanges;
  }, [refs]);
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
  const refs = useBridgeRefs(routeDashboardId);
  const [, setStageTick] = useState(0);
  const bumpStageTick = useCallback(() => {
    setStageTick((tick) => {
      return tick + 1;
    });
  }, []);
  useSyncRoute({ routeDashboardId, refs });
  useSettleReceipts(refs);
  const submit = useSubmitDashboardEdit({ refs, bumpStageTick });
  const { getRoute, getReceipt, claimAnalytics, isDirty } =
    useBridgeReaders(refs);

  const bridge = useMemo<DashboardEditBridge>(() => {
    return { getRoute, submit, getReceipt, claimAnalytics, isDirty };
  }, [getRoute, submit, getReceipt, claimAnalytics, isDirty]);

  return (
    <DashboardEditBridgeContext.Provider value={bridge}>
      {children}
    </DashboardEditBridgeContext.Provider>
  );
}
