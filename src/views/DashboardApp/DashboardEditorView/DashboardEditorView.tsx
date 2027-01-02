import { useLingui } from "@lingui/react/macro";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DashboardClient } from "@/clients/dashboards/DashboardClient/DashboardClient";
import { useUserAppRoles } from "@/hooks/permissions/useUserAppRoles/useUserAppRoles";
import { notifyError, notifySuccess } from "@/utils/notifications/notify";
import { getVersionFromAvaPageData } from "@/views/DashboardApp/AvaPage/migrations/getVersionFromAvaPageData";
import { getAvaPageMetadataFromDashboard } from "@/views/DashboardApp/AvaPage/utils/getAvaPageMetadataFromDashboard/getAvaPageMetadataFromDashboard";
import { upgradeAvaPageData } from "@/views/DashboardApp/AvaPage/utils/upgradeAvaPageData";
import { DashboardEditorStateManager } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import { DashboardEditorContent } from "@/views/DashboardApp/DashboardEditorView/DashboardEditorContent";
import {
  createDashboardSaveOrderState,
  enqueueDashboardSave,
} from "@/views/DashboardApp/DashboardEditorView/dashboardSaveHelpers";
import { useDashboardPuckConfig } from "@/views/DashboardApp/DashboardEditorView/useDashboardPuckConfig/useDashboardPuckConfig";
import "@puckeditor/core/puck.css";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type {
  DashboardUpdateMutationResult,
  PendingSaveSnapshot,
  SeenDashboard,
} from "@/views/DashboardApp/DashboardEditorView/dashboardSaveHelpers";
import type { ReactElement, RefObject } from "react";

type Props = {
  dashboard: Dashboard.T;
  workspaceSlug: string;
};

function _getInitialEditorData(
  options: Readonly<{ dashboard: Dashboard.T; untitledDashboard: string }>,
): AvaPageData {
  const dashboardConfigData = options.dashboard.config as AvaPageData;
  return upgradeAvaPageData({
    ...dashboardConfigData,
    root: {
      ...dashboardConfigData.root,
      props: {
        ...dashboardConfigData.root.props,
        title: options.dashboard.name || options.untitledDashboard,
        schemaVersion: getVersionFromAvaPageData(dashboardConfigData),
      },
    },
  });
}

function useRegisterActiveDashboard(
  options: Readonly<{
    dashboardId: Dashboard.Id;
    initialEditorData: AvaPageData;
    dispatch: ReturnType<typeof DashboardEditorStateManager.useDispatch>;
  }>,
): void {
  const { dashboardId, initialEditorData, dispatch } = options;
  const initialEditorDataRef = useRef(initialEditorData);
  useEffect(
    function trackInitialEditorData() {
      initialEditorDataRef.current = initialEditorData;
    },
    [initialEditorData],
  );
  useEffect(
    function registerActiveDashboard() {
      // Seed from a ref so a loader refetch with a new dashboard object does
      // not remount Puck. Unsaved edits live in editorData; bumping
      // editorRevision would reload the canvas table.
      dispatch.setActiveDashboard({
        dashboardId,
        editorData: initialEditorDataRef.current,
      });
      return () => {
        return dispatch.setActiveDashboard(undefined);
      };
    },
    [dashboardId, dispatch],
  );
}

type UseDashboardSaveMutationOptions = {
  dashboard: Dashboard.T;
  savedMessage: string;
  pendingSavesRef: React.RefObject<WeakMap<object, PendingSaveSnapshot>>;
  appliedSaveSequenceRef: React.RefObject<number>;
  onDashboardSaved: (dashboard: Dashboard.T) => void;
  dispatch: ReturnType<typeof DashboardEditorStateManager.useDispatch>;
};

/**
 * The dashboard update, which marks the editor saved and refreshes its
 * queries.
 */
function useDashboardSaveMutation({
  dashboard,
  savedMessage,
  dispatch,
  pendingSavesRef,
  appliedSaveSequenceRef,
  onDashboardSaved,
}: UseDashboardSaveMutationOptions): DashboardUpdateMutationResult {
  const activeDashboardIdRef = useRef(dashboard.id);
  activeDashboardIdRef.current = dashboard.id;
  return DashboardClient.useUpdate({
    queriesToInvalidate: [
      DashboardClient.QueryKeys.getAll(),
      DashboardClient.QueryKeys.getById({ id: dashboard.id }),
    ],
    onSuccess: (updatedDashboard, variables) => {
      if (
        variables.from.id !== activeDashboardIdRef.current ||
        updatedDashboard.id !== activeDashboardIdRef.current
      ) {
        return;
      }
      const pending = pendingSavesRef.current.get(variables);
      if (
        pending === undefined ||
        pending.sequence > appliedSaveSequenceRef.current
      ) {
        appliedSaveSequenceRef.current =
          pending?.sequence ?? appliedSaveSequenceRef.current;
        onDashboardSaved(updatedDashboard);
      }
      notifySuccess(savedMessage);
      dispatch.markSaved(pending?.editorData);
    },
  });
}

type UseSaveDashboardOptions = {
  dashboard: Dashboard.T;
  dashboardTitle: string;
  editorData: AvaPageData | undefined;
  onDashboardSaved: (dashboard: Dashboard.T) => void;
  savedMessage: string;
  dispatch: ReturnType<typeof DashboardEditorStateManager.useDispatch>;
};

function useNotifySaveFailure(): (error: unknown) => void {
  const { t } = useLingui();
  return useCallback(
    (error: unknown) => {
      notifyError(
        t`Failed to save dashboard: ${error instanceof Error ? error.message : String(error)}`,
      );
    },
    [t],
  );
}

/**
 * Holds the dashboard that the editor content is based on. Each dashboard that
 * is opened gets its own holder, so a save that ends late updates the holder
 * of the dashboard it belongs to.
 */
function useSeenDashboard(dashboard: Dashboard.T): RefObject<SeenDashboard> {
  const latestDashboardRef = useRef(dashboard);
  latestDashboardRef.current = dashboard;
  const seenDashboardRef = useRef<SeenDashboard>({ dashboard });
  useEffect(
    function holdOpenedDashboard() {
      seenDashboardRef.current = { dashboard: latestDashboardRef.current };
    },
    [dashboard.id],
  );
  return seenDashboardRef;
}

type OrderedDashboardSave = {
  saveDashboard: ReturnType<typeof useDashboardSaveMutation>[0];
  pendingSavesRef: RefObject<WeakMap<object, PendingSaveSnapshot>>;
  saveOrderRef: RefObject<ReturnType<typeof createDashboardSaveOrderState>>;
};

/** The save mutation, with what keeps overlapping saves in order. */
function useOrderedDashboardSave(
  options: Readonly<UseSaveDashboardOptions>,
): OrderedDashboardSave {
  const pendingSavesRef = useRef(new WeakMap<object, PendingSaveSnapshot>());
  const saveOrderRef = useRef(createDashboardSaveOrderState());
  const appliedSaveSequenceRef = useRef(0);
  const [saveDashboard] = useDashboardSaveMutation({
    dashboard: options.dashboard,
    savedMessage: options.savedMessage,
    dispatch: options.dispatch,
    pendingSavesRef,
    appliedSaveSequenceRef,
    onDashboardSaved: options.onDashboardSaved,
  });
  return { saveDashboard, pendingSavesRef, saveOrderRef };
}

function useSaveDashboard(
  options: Readonly<UseSaveDashboardOptions>,
): (savedData: AvaPageData) => void {
  const queryClient = useQueryClient();
  const notifySaveFailure = useNotifySaveFailure();
  const { dashboard, dashboardTitle, editorData } = options;
  const { id: dashboardId, workspaceId } = dashboard;
  const seenDashboardRef = useSeenDashboard(dashboard);
  const { saveDashboard, pendingSavesRef, saveOrderRef } =
    useOrderedDashboardSave(options);
  // Depends on the primitives, not on `options`: the caller builds that object
  // inline, so a new identity arrives on every render and the callback would
  // memoize nothing.
  return useCallback(
    (savedData: AvaPageData): void => {
      enqueueDashboardSave({
        savedData,
        dashboardId,
        seenDashboard: seenDashboardRef.current,
        dashboardTitle,
        workspaceId,
        queryClient,
        pendingSavesRef,
        editorSnapshot: editorData,
        saveOrder: saveOrderRef.current,
        saveDashboard,
        notifySaveFailure,
      });
    },
    [
      dashboardId,
      dashboardTitle,
      saveDashboard,
      workspaceId,
      queryClient,
      notifySaveFailure,
      editorData,
      seenDashboardRef,
      pendingSavesRef,
      saveOrderRef,
    ],
  );
}

/** Public type for dashboard editor view state. */
export type DashboardEditorViewState = {
  dashboardTitle: string;
  editorData: AvaPageData | undefined;
  editorRevision: number;
  hasUnsavedChanges: boolean;
  initialEditorData: AvaPageData;
  isShareOnlyAccess: boolean;
  metadata: ReturnType<typeof getAvaPageMetadataFromDashboard>;
  onSave: (savedData: AvaPageData) => void;
  puckConfig: ReturnType<typeof useDashboardPuckConfig>;
  dispatch: ReturnType<typeof DashboardEditorStateManager.useDispatch>;
};

function useInitialEditorData(
  options: Readonly<{
    dashboard: Dashboard.T;
    dashboardTitle: string;
  }>,
): AvaPageData {
  return useMemo(() => {
    return _getInitialEditorData({
      dashboard: options.dashboard,
      untitledDashboard: options.dashboardTitle,
    });
  }, [options.dashboard, options.dashboardTitle]);
}

function useDashboardEditorMetadata(
  dashboard: Readonly<Dashboard.T>,
): ReturnType<typeof getAvaPageMetadataFromDashboard> {
  return useMemo(() => {
    return getAvaPageMetadataFromDashboard({ dashboard, surface: "editor" });
  }, [dashboard]);
}

function useDashboardEditorViewState(
  options: Readonly<{
    dashboard: Dashboard.T;
    onDashboardSaved: (dashboard: Dashboard.T) => void;
  }>,
): DashboardEditorViewState {
  const { dashboard, onDashboardSaved } = options;
  const { t, i18n } = useLingui();
  const [appRoles] = useUserAppRoles();
  const dispatch = DashboardEditorStateManager.useDispatch();
  const editorState = DashboardEditorStateManager.useState();
  const dashboardTitle = dashboard.name ?? t`Untitled dashboard`;
  const initialEditorData = useInitialEditorData({ dashboard, dashboardTitle });
  useRegisterActiveDashboard({
    dashboardId: dashboard.id,
    initialEditorData,
    dispatch,
  });
  const puckConfig = useDashboardPuckConfig({
    dashboardTitle,
    workspaceId: dashboard.workspaceId,
    dashboardId: dashboard.id,
    i18n,
  });
  const onSave = useSaveDashboard({
    dashboard,
    dashboardTitle,
    editorData: editorState.editorData,
    onDashboardSaved,
    savedMessage: t`Dashboard saved successfully!`,
    dispatch,
  });
  return {
    dashboardTitle,
    ...editorState,
    initialEditorData,
    isShareOnlyAccess: !!appRoles && !appRoles.dashboards,
    metadata: useDashboardEditorMetadata(dashboard),
    onSave,
    puckConfig,
    dispatch,
  };
}

/** Renders the dashboard editor and its persistence toolbar. */
export function DashboardEditorView({
  dashboard,
  workspaceSlug,
}: Readonly<Props>): ReactElement {
  const [savedDashboard, setSavedDashboard] = useState<{
    loaded: Dashboard.T;
    updated: Dashboard.T;
  }>();
  const currentDashboard =
    savedDashboard?.loaded === dashboard ? savedDashboard.updated : dashboard;
  const onDashboardSaved = useCallback(
    (updated: Dashboard.T) => {
      setSavedDashboard({ loaded: dashboard, updated });
    },
    [dashboard],
  );
  const state = useDashboardEditorViewState({
    dashboard: currentDashboard,
    onDashboardSaved,
  });
  return (
    <DashboardEditorContent
      dashboard={currentDashboard}
      state={state}
      workspaceSlug={workspaceSlug}
    />
  );
}
