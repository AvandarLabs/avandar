import { useCallback, useEffect, useMemo, useRef } from "react";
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

type WaiterEntry = {
  readonly epoch: number;
  readonly promise: Promise<DashboardEditDeliveryOutcome>;
  readonly settle: (outcome: DashboardEditDeliveryOutcome) => void;
};

type Props = {
  pathname: string;
  children: ReactNode;
};

function useSyncRouteAndReceipts(options: {
  routeDashboardId: string | undefined;
  routeRef: React.MutableRefObject<{
    dashboardId: string | undefined;
    epoch: number;
  }>;
  waitersRef: React.MutableRefObject<Map<string, WaiterEntry>>;
}): void {
  const { routeDashboardId, routeRef, waitersRef } = options;
  const state = DashboardEditorStateManager.useState();
  const dispatch = DashboardEditorStateManager.useDispatch();
  const lastDashboardIdRef = useRef<string | undefined>(routeDashboardId);

  useEffect(() => {
    if (lastDashboardIdRef.current !== routeDashboardId) {
      lastDashboardIdRef.current = routeDashboardId;
      const nextEpoch = routeRef.current.epoch + 1;
      routeRef.current = { dashboardId: routeDashboardId, epoch: nextEpoch };
      waitersRef.current.forEach((waiter, key) => {
        if (waiter.epoch !== nextEpoch) {
          waitersRef.current.delete(key);
          waiter.settle("stale");
        }
      });
    }
    dispatch.setEditorRoute({
      dashboardId: routeRef.current.dashboardId,
      epoch: routeRef.current.epoch,
    });
  }, [routeDashboardId, dispatch, routeRef, waitersRef]);

  useEffect(() => {
    const receipts = state.editReceipts ?? {};
    waitersRef.current.forEach((waiter, key) => {
      const receipt = receipts[key];
      if (receipt) {
        waitersRef.current.delete(key);
        waiter.settle(receipt.outcome);
      }
    });
  }, [state.editReceipts, waitersRef]);
}

function _createWaiterEntry(options: {
  key: string;
  epoch: number;
  signal?: AbortSignal;
  waitersRef: React.MutableRefObject<Map<string, WaiterEntry>>;
}): Promise<DashboardEditDeliveryOutcome> {
  const { key, epoch, signal, waitersRef } = options;
  let settleFn: (outcome: DashboardEditDeliveryOutcome) => void = () => {};
  const promise = new Promise<DashboardEditDeliveryOutcome>((resolve) => {
    settleFn = resolve;
  });
  const settle = (outcome: DashboardEditDeliveryOutcome) => {
    waitersRef.current.delete(key);
    settleFn(outcome);
  };
  waitersRef.current.set(key, { epoch, promise, settle });
  if (signal) {
    signal.addEventListener(
      "abort",
      () => {
        settle("stale");
      },
      { once: true },
    );
  }
  return promise;
}

function useSubmitDashboardEdit(options: {
  routeRef: React.MutableRefObject<{
    dashboardId: string | undefined;
    epoch: number;
  }>;
  waitersRef: React.MutableRefObject<Map<string, WaiterEntry>>;
}): DashboardEditBridge["submit"] {
  const { routeRef, waitersRef } = options;
  const state = DashboardEditorStateManager.useState();
  const dispatch = DashboardEditorStateManager.useDispatch();
  const latestStateRef = useRef(state);

  useEffect(() => {
    latestStateRef.current = state;
  }, [state]);

  return useCallback(
    (
      submitOptions: Readonly<SubmitDashboardEditOptions>,
    ): Promise<DashboardEditDeliveryOutcome> => {
      const { dashboardId, epoch, pendingId, edit, isCurrent, signal } =
        submitOptions;
      if (
        signal?.aborted ||
        !isCurrent() ||
        routeRef.current.epoch !== epoch ||
        routeRef.current.dashboardId !== dashboardId
      ) {
        return Promise.resolve("stale");
      }
      const key = makeDashboardEditReceiptKey({ epoch, pendingId });
      const existingReceipt = latestStateRef.current.editReceipts?.[key];
      if (existingReceipt) {
        return Promise.resolve(existingReceipt.outcome);
      }
      const existingWaiter = waitersRef.current.get(key);
      if (existingWaiter) {
        return existingWaiter.promise;
      }
      const promise = _createWaiterEntry({ key, epoch, signal, waitersRef });
      dispatch.queuePendingEdit({ dashboardId, epoch, pendingId, edit });
      return promise;
    },
    [dispatch, routeRef, waitersRef],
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

  useSyncRouteAndReceipts({ routeDashboardId, routeRef, waitersRef });
  const submit = useSubmitDashboardEdit({ routeRef, waitersRef });
  const getRoute = useCallback(() => {
    return { ...routeRef.current };
  }, []);

  const bridge = useMemo<DashboardEditBridge>(() => {
    return { getRoute, submit };
  }, [getRoute, submit]);

  return (
    <DashboardEditBridgeContext.Provider value={bridge}>
      {children}
    </DashboardEditBridgeContext.Provider>
  );
}
