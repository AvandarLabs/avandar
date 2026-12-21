import { useEffect, useRef } from "react";
import { applyDashboardEdit } from "@/views/DashboardApp/AvaPage/utils/applyDashboardEdit/applyDashboardEdit";
import {
  useDashboardEditBridge,
  type DashboardEditBridge as DashboardEditBridgeHandle,
} from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridgeContext";
import {
  DashboardEditorStateManager,
  type DashboardEditorAppState,
} from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";

/** Handles exposed by the real mounted DashboardEditBridge test harness. */
export type BridgeHarnessHandles = {
  bridge: DashboardEditBridgeHandle;
  dispatch: ReturnType<typeof DashboardEditorStateManager.useDispatch>;
  stateRef: { current: DashboardEditorAppState };
};

function _applyPendingEditsForDashboard(options: {
  dashboardId: string;
  state: DashboardEditorAppState;
  dispatch: ReturnType<typeof DashboardEditorStateManager.useDispatch>;
}): void {
  const { dashboardId, state, dispatch } = options;
  if (
    state.activeDashboardId !== dashboardId ||
    !state.editorData ||
    state.pendingEdits.length === 0
  ) {
    return;
  }
  const matching = state.pendingEdits.filter((entry) => {
    return entry.dashboardId === dashboardId;
  });
  if (matching.length === 0) {
    return;
  }
  let nextData = state.editorData;
  const completed = matching.map((entry) => {
    const applied = applyDashboardEdit({ data: nextData, edit: entry.edit });
    nextData = applied.data;
    return {
      pendingId: entry.pendingId,
      outcome: (!applied.changed
        ? "unchanged"
        : applied.fallback
          ? "fallback"
          : "applied") as "applied" | "fallback" | "unchanged",
      blockCountAfter: nextData.content.length,
    };
  });
  const anyChanged = completed.some((entry) => {
    return entry.outcome !== "unchanged";
  });
  if (anyChanged) {
    dispatch.setEditorData(nextData);
  }
  dispatch.completePendingEdits({ dashboardId, completed });
  if (anyChanged) {
    dispatch.updateEditorData(nextData);
  }
}

/**
 * Real registering editor child that applies pendingEdits and echoes via
 * updateEditorData.
 */
export function RealEditorChild({
  dashboardId,
  initialData,
  onReady,
}: {
  dashboardId: string;
  initialData: AvaPageData;
  onReady: (handles: BridgeHarnessHandles) => void;
}): null {
  const bridge = useDashboardEditBridge();
  const state = DashboardEditorStateManager.useState();
  const dispatch = DashboardEditorStateManager.useDispatch();
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    onReady({ bridge, dispatch, stateRef });
  }, [bridge, dispatch, onReady]);

  useEffect(() => {
    dispatch.setActiveDashboard({ dashboardId, editorData: initialData });
    return () => {
      dispatch.setActiveDashboard(undefined);
    };
  }, [dashboardId, dispatch, initialData]);

  useEffect(() => {
    _applyPendingEditsForDashboard({ dashboardId, state, dispatch });
  }, [dashboardId, dispatch, state]);

  return null;
}

/**
 * Observer child mounted before the editor to inspect bridge state during
 * buffered delivery.
 */
export function BridgeObserver({
  onReady,
}: {
  onReady: (handles: BridgeHarnessHandles) => void;
}): null {
  const bridge = useDashboardEditBridge();
  const state = DashboardEditorStateManager.useState();
  const dispatch = DashboardEditorStateManager.useDispatch();
  const stateRef = useRef(state);
  stateRef.current = state;
  useEffect(() => {
    onReady({ bridge, dispatch, stateRef });
  }, [bridge, dispatch, onReady]);
  return null;
}
