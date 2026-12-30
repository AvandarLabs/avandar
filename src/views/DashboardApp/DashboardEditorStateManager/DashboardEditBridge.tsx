import { propNotEq } from "@avandar/utils";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  DashboardEditBridgeContext,
  getEditorDashboardIdFromPathname,
  type DashboardEditBridge,
  type DashboardEditKey,
} from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridgeContext";
import {
  createBridgeWaiterEntry,
  flushStagedEditsForActive,
  getKnownOutcomeFromSubmission,
  settleBridgeWaiters,
  type BridgeRouteRef,
  type BridgeStagedRef,
  type BridgeWaitersRef,
} from "@/views/DashboardApp/DashboardEditorStateManager/dashboardEditBridgeHelpers";
import {
  DashboardEditorStateManager,
  makeDashboardEditReceiptKeyFromIds,
} from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import type { EditorRoute } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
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
  const routeRef = useRef<EditorRoute>({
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
        predicate: propNotEq("epoch", nextEpoch),
      });
    }
    dispatch.setEditorRoute({
      dashboardId: refs.routeRef.current.dashboardId,
      epoch: refs.routeRef.current.epoch,
    });
  }, [routeDashboardId, dispatch, refs]);

  useEffect(
    function releasePendingEditsOnUnmount() {
      const mountedRef = refs.mountedRef;
      mountedRef.current = true;
      const waiters = refs.waitersRef.current;
      const staged = refs.stagedRef.current;
      return () => {
        mountedRef.current = false;
        staged.clear();
        settleBridgeWaiters({ waiters });
      };
    },
    [refs],
  );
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
    (submitOptions) => {
      const { dashboardId, epoch, pendingId, signal, isCurrent } =
        submitOptions;
      const key = makeDashboardEditReceiptKeyFromIds({ epoch, pendingId });
      const early = getKnownOutcomeFromSubmission({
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
    (options: Readonly<DashboardEditKey>) => {
      const key = makeDashboardEditReceiptKeyFromIds(options);
      return refs.latestStateRef.current.editReceipts?.[key];
    },
    [refs],
  );
  const claimAnalytics = useCallback(
    (options: Readonly<DashboardEditKey>) => {
      const key = makeDashboardEditReceiptKeyFromIds(options);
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
 * Lets chat deliver edits to the open dashboard editor and await each outcome.
 * Edits meant for an earlier editor visit resolve as stale. Mounted by
 * `WorkspaceLayoutContents` inside `DashboardEditorStateManager.Provider` and
 * read through `useDashboardEditBridge`.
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
