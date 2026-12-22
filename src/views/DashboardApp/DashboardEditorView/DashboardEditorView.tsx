import { useLingui } from "@lingui/react/macro";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { saveDashboardIfUnchanged } from "@/clients/dashboards/saveDashboardIfUnchanged/saveDashboardIfUnchanged";
import { useUserAppRoles } from "@/hooks/permissions/useUserAppRoles/useUserAppRoles";
import { notifyError } from "@/utils/notifications/notify";
import { getVersionFromAvaPageData } from "@/views/DashboardApp/AvaPage/migrations/getVersionFromAvaPageData";
import { getAvaPageMetadataFromDashboard } from "@/views/DashboardApp/AvaPage/utils/getAvaPageMetadataFromDashboard/getAvaPageMetadataFromDashboard";
import { upgradeAvaPageData } from "@/views/DashboardApp/AvaPage/utils/upgradeAvaPageData";
import { useDashboardEditBridge } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridgeContext";
import { DashboardEditorStateManager } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import { areDashboardSeedVersionsEqual, compareDashboardSeedVersions } from "@/views/DashboardApp/DashboardEditorStateManager/dashboardSeedVersionHelpers/dashboardSeedVersionHelpers";
import { DashboardEditorContent } from "@/views/DashboardApp/DashboardEditorView/DashboardEditorContent";
import {
  enqueueDashboardSave,
  clearFailedDashboardSave,
  getDashboardSeedVersion,
  getLatestPendingDashboardSnapshot,
  subscribeToDashboardSaveSettlement,
} from "@/views/DashboardApp/DashboardEditorView/dashboardSaveQueue";
import {
  getDashboardTitleFromPuckData,
  useDashboardPuckConfig,
} from "@/views/DashboardApp/DashboardEditorView/useDashboardPuckConfig/useDashboardPuckConfig";
import { useDashboardDocumentTitle } from "@/views/DashboardApp/useDashboardDocumentTitle";
import "@puckeditor/core/puck.css";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type { DashboardEditorSeedVersion } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import type { ReactElement } from "react";

type Props = {
  dashboard: Dashboard.T;
  workspaceSlug: string;
};

type DashboardEditorSeed = {
  editorData: AvaPageData;
  seedVersion: DashboardEditorSeedVersion;
  hasPendingSave: boolean;
  retireFailedSave?: boolean;
};

function _getInitialEditorData(
  options: Readonly<{ dashboard: Dashboard.T; untitledDashboard: string }>,
): DashboardEditorSeed {
  const pendingSnapshot = getLatestPendingDashboardSnapshot({
    workspaceId: options.dashboard.workspaceId,
    dashboardId: options.dashboard.id,
  });
  const loadedVersion = getDashboardSeedVersion(options.dashboard);
  const loadedRowIsNewer = pendingSnapshot && compareDashboardSeedVersions({
    incoming: loadedVersion,
    current: pendingSnapshot.seedVersion,
  }) > 0;
  if (pendingSnapshot && !loadedRowIsNewer) {
    return {
      editorData: pendingSnapshot.data,
      seedVersion: pendingSnapshot.seedVersion,
      hasPendingSave: true,
    };
  }
  const dashboardConfigData = options.dashboard.config as AvaPageData;
  const editorData = upgradeAvaPageData({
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
  return {
    editorData,
    seedVersion: loadedVersion,
    hasPendingSave: false,
    retireFailedSave: !!loadedRowIsNewer,
  };
}

function useRegisterActiveDashboard(
  options: Readonly<{
    dashboardId: Dashboard.Id;
    workspaceId: Dashboard.T["workspaceId"];
    seed: DashboardEditorSeed;
    dispatch: ReturnType<typeof DashboardEditorStateManager.useDispatch>;
  }>,
): void {
  const { dashboardId, seed, dispatch } = options;
  const state = DashboardEditorStateManager.useState();
  useEffect(
    function retireRecoveryAfterAuthoritativeSeed() {
      if (
        seed.retireFailedSave &&
        state.activeDashboardId === dashboardId &&
        !state.hasUnsavedChanges &&
        areDashboardSeedVersionsEqual({ left: state.seedVersion, right: seed.seedVersion })
      ) {
        clearFailedDashboardSave({ workspaceId: options.workspaceId, dashboardId });
      }
    },
    [dashboardId, options.workspaceId, seed, state],
  );
  useEffect(
    function reconcileDashboardSeed() {
      dispatch.setActiveDashboard({ dashboardId, ...seed });
    },
    [dashboardId, seed, dispatch],
  );
  useEffect(
    function registerActiveDashboard() {
      const unsubscribe = subscribeToDashboardSaveSettlement({
        dashboardId,
        listener: ({ entry, seedVersion, baseVersion }) => {
          const payload = {
            dashboardId: entry.dashboardId,
            epoch: entry.epoch,
            savedData: entry.savedData,
          };
          if (seedVersion) {
            dispatch.markSaved({ ...payload, seedVersion, baseVersion });
          } else {
            dispatch.markSaveFailed(payload);
          }
        },
      });
      return () => {
        unsubscribe();
        dispatch.setActiveDashboard(undefined);
      };
    },
    [dashboardId, dispatch],
  );
}

type SaveDashboardOptions = Readonly<{
  dashboard: Dashboard.T;
  dashboardTitle: string;
  seedVersion: DashboardEditorSeedVersion;
  savedMessage: string;
  dispatch: ReturnType<typeof DashboardEditorStateManager.useDispatch>;
}>;

function useSaveDashboard(
  options: SaveDashboardOptions,
): (savedData: AvaPageData) => void {
  const queryClient = useQueryClient();
  const { t } = useLingui();
  const bridge = useDashboardEditBridge();
  const depsRef = useRef({ options, queryClient, t });
  depsRef.current = { options, queryClient, t };

  return useCallback(
    (savedData: AvaPageData): void => {
      const deps = depsRef.current;
      const route = bridge.getRoute();
      const targetDashboardId = deps.options.dashboard.id;
      const targetEpoch = route.epoch;
      enqueueDashboardSave({
        workspaceId: deps.options.dashboard.workspaceId,
        dashboardId: targetDashboardId,
        dashboardTitle: deps.options.dashboardTitle,
        seedVersion: deps.options.seedVersion,
        conflictMessage: t`This dashboard changed since you opened it. Copy your changes, then reopen it before saving.`,
        savedData,
        epoch: targetEpoch,
        savedMessage: deps.options.savedMessage,
        queryClient: deps.queryClient,
        saveIfUnchangedAsync: saveDashboardIfUnchanged,
        dispatch: deps.options.dispatch,
        onError: (error) => {
          notifyError(
            t`Failed to save dashboard: ${error instanceof Error ? error.message : String(error)}`,
          );
        },
        isCurrentVisit: () => {
          const current = bridge.getRoute();
          return (
            current.dashboardId === targetDashboardId &&
            current.epoch === targetEpoch
          );
        },
      });
    },
    [bridge, t],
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
): DashboardEditorSeed {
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
  dashboard: Readonly<Dashboard.T>,
): DashboardEditorViewState {
  const { t, i18n } = useLingui();
  const [appRoles] = useUserAppRoles();
  const dispatch = DashboardEditorStateManager.useDispatch();
  const { activeDashboardId, editorData, editorRevision, hasUnsavedChanges, seedVersion } =
    DashboardEditorStateManager.useState();
  const dashboardTitle = dashboard.name ?? t`Untitled dashboard`;
  const seed = useInitialEditorData({ dashboard, dashboardTitle });
  useRegisterActiveDashboard({
    dashboardId: dashboard.id,
    workspaceId: dashboard.workspaceId,
    seed,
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
    seedVersion: activeDashboardId === dashboard.id ? seedVersion ?? seed.seedVersion : seed.seedVersion,
    savedMessage: t`Dashboard saved successfully!`,
    dispatch,
  });
  const metadata = useDashboardEditorMetadata(dashboard);
  return {
    dashboardTitle,
    editorData,
    editorRevision,
    hasUnsavedChanges,
    initialEditorData: seed.editorData,
    isShareOnlyAccess: !!appRoles && !appRoles.dashboards,
    metadata,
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
  const state = useDashboardEditorViewState(dashboard);
  const { activeDashboardId } = DashboardEditorStateManager.useState();
  useDashboardDocumentTitle(
    activeDashboardId === dashboard.id && state.editorData
      ? (getDashboardTitleFromPuckData(state.editorData) ??
          state.dashboardTitle)
      : state.dashboardTitle,
  );
  return (
    <DashboardEditorContent
      dashboard={dashboard}
      state={state}
      workspaceSlug={workspaceSlug}
    />
  );
}
