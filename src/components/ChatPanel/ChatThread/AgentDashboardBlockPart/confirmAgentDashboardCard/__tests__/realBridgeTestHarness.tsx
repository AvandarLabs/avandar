import { useEffect, useRef } from "react";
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

/**
 * Real registering editor child that registers the active dashboard and
 * echoes editor updates through Puck's `updateEditorData` path.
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
  const lastEchoedRevisionRef = useRef<number>(state.editorRevision);

  useEffect(
    function reportBridgeReady() {
      onReady({ bridge, dispatch, stateRef });
    },
    [bridge, dispatch, onReady],
  );

  useEffect(
    function registerActiveDashboard() {
      dispatch.setActiveDashboard({ dashboardId, editorData: initialData });
      return () => {
        dispatch.setActiveDashboard(undefined);
      };
    },
    [dashboardId, dispatch, initialData],
  );

  useEchoEditorRevision({
    dashboardId,
    state,
    dispatch,
    lastEchoedRevisionRef,
  });

  return null;
}

/** Echoes each new editor revision back through the Puck update path. */
function useEchoEditorRevision(
  options: Readonly<{
    dashboardId: string;
    state: DashboardEditorAppState;
    dispatch: ReturnType<typeof DashboardEditorStateManager.useDispatch>;
    lastEchoedRevisionRef: { current: number };
  }>,
): void {
  const { dashboardId, state, dispatch, lastEchoedRevisionRef } = options;
  useEffect(
    function echoEditorRevision() {
      if (
        state.activeDashboardId !== dashboardId ||
        !state.editorData ||
        state.editorRevision === lastEchoedRevisionRef.current
      ) {
        return;
      }
      lastEchoedRevisionRef.current = state.editorRevision;
      dispatch.updateEditorData({
        dashboardId,
        revision: state.editorRevision,
        editorData: state.editorData,
      });
    },
    [dashboardId, dispatch, lastEchoedRevisionRef, state],
  );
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
  useEffect(
    function reportBridgeReady() {
      onReady({ bridge, dispatch, stateRef });
    },
    [bridge, dispatch, onReady],
  );
  return null;
}
