import { useLingui } from "@lingui/react/macro";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useRef, useState } from "react";
import { saveDashboardIfUnchanged } from "@/clients/dashboards/saveDashboardIfUnchanged/saveDashboardIfUnchanged";
import { useUserAppRoles } from "@/hooks/permissions/useUserAppRoles/useUserAppRoles";
import { notifyError } from "@/utils/notifications/notify";
import { getVersionFromAvaPageData } from "@/views/DashboardApp/AvaPage/migrations/getVersionFromAvaPageData";
import { getAvaPageMetadataFromDashboard } from "@/views/DashboardApp/AvaPage/utils/getAvaPageMetadataFromDashboard/getAvaPageMetadataFromDashboard";
import { upgradeAvaPageData } from "@/views/DashboardApp/AvaPage/utils/upgradeAvaPageData";
import { useDashboardEditBridge } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridgeContext";
import { DashboardEditorStateManager } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import {
  compareDashboardSeedVersions,
  isNewerDashboardEdit,
} from "@/views/DashboardApp/DashboardEditorStateManager/dashboardSeedVersionHelpers/dashboardSeedVersionHelpers";
import { DashboardEditorContent } from "@/views/DashboardApp/DashboardEditorView/DashboardEditorContent";
import { DashboardSaveQueue } from "@/views/DashboardApp/DashboardEditorView/DashboardSaveQueue/DashboardSaveQueue";
import {
  getDashboardTitleFromPuckData,
  useDashboardPuckConfig,
} from "@/views/DashboardApp/DashboardEditorView/useDashboardPuckConfig/useDashboardPuckConfig";
import { useDashboardDocumentTitle } from "@/views/DashboardApp/useDashboardDocumentTitle";
import {
  useRegisterActiveDashboard,
  type DashboardEditorSeed,
} from "./useRegisterActiveDashboard";
import "@puckeditor/core/puck.css";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type { DashboardEditorSeedVersion } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import type { ReactElement } from "react";

type Props = {
  dashboard: Dashboard.T;
  workspaceSlug: string;
};

function _getInitialEditorData(
  options: Readonly<{ dashboard: Dashboard.T; untitledDashboard: string }>,
): DashboardEditorSeed {
  const pendingSnapshot = DashboardSaveQueue.getLatestPendingDashboardSnapshot({
    workspaceId: options.dashboard.workspaceId,
    dashboardId: options.dashboard.id,
  });
  const loadedVersion = DashboardSaveQueue.getSeedVersionFromDashboard(
    options.dashboard,
  );
  const loadedRowIsNewer =
    pendingSnapshot &&
    isNewerDashboardEdit({
      incoming: loadedVersion,
      current: pendingSnapshot.seedVersion,
    });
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

type SaveDashboardOptions = {
  dashboard: Dashboard.T;
  dashboardTitle: string;
  seedVersion: DashboardEditorSeedVersion;
  savedMessage: string;
  dispatch: ReturnType<typeof DashboardEditorStateManager.useDispatch>;
};

function useSaveDashboard(
  options: Readonly<SaveDashboardOptions>,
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
      deps.options.dispatch.noteExplicitSaveAttempt();
      DashboardSaveQueue.enqueueDashboardSave({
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

type DashboardEditingContext = {
  i18n: ReturnType<typeof useLingui>["i18n"];
  appRoles: ReturnType<typeof useUserAppRoles>[0];
  dispatch: ReturnType<typeof DashboardEditorStateManager.useDispatch>;
  editorState: ReturnType<typeof DashboardEditorStateManager.useState>;
  dashboardTitle: string;
  seed: DashboardEditorSeed;
  savedMessage: string;
};

type EditedDashboardOptions = Readonly<{
  dashboard: Dashboard.T;
  onDashboardSaved: (dashboard: Dashboard.T) => void;
}>;

function useDashboardEditingContext(
  options: EditedDashboardOptions,
): DashboardEditingContext {
  const { dashboard, onDashboardSaved } = options;
  const { t, i18n } = useLingui();
  const [appRoles] = useUserAppRoles();
  const dispatch = DashboardEditorStateManager.useDispatch();
  const editorState = DashboardEditorStateManager.useState();
  const dashboardTitle = dashboard.name ?? t`Untitled dashboard`;
  const seed = useInitialEditorData({ dashboard, dashboardTitle });
  useRegisterActiveDashboard({
    dashboardId: dashboard.id,
    workspaceId: dashboard.workspaceId,
    seed,
    dispatch,
    onDashboardSaved,
  });
  return {
    i18n,
    appRoles,
    dispatch,
    editorState,
    dashboardTitle,
    seed,
    savedMessage: t`Dashboard saved successfully!`,
  };
}

function useDashboardContextSave(options: {
  dashboard: Readonly<Dashboard.T>;
  context: DashboardEditingContext;
}): (savedData: AvaPageData) => void {
  const { dashboard, context } = options;
  const { editorState, seed } = context;
  return useSaveDashboard({
    dashboard,
    dashboardTitle: context.dashboardTitle,
    seedVersion:
      editorState.activeDashboardId === dashboard.id
        ? (editorState.seedVersion ?? seed.seedVersion)
        : seed.seedVersion,
    savedMessage: context.savedMessage,
    dispatch: context.dispatch,
  });
}

function useDashboardEditorViewState(
  options: EditedDashboardOptions,
): DashboardEditorViewState {
  const { dashboard } = options;
  const context = useDashboardEditingContext(options);
  const { i18n, appRoles, dispatch, editorState, dashboardTitle, seed } =
    context;
  const puckConfig = useDashboardPuckConfig({
    dashboardTitle,
    workspaceId: dashboard.workspaceId,
    dashboardId: dashboard.id,
    i18n,
  });
  const onSave = useDashboardContextSave({ dashboard, context });
  const metadata = useDashboardEditorMetadata(dashboard);
  return {
    dashboardTitle,
    editorData: editorState.editorData,
    editorRevision: editorState.editorRevision,
    hasUnsavedChanges: editorState.hasUnsavedChanges,
    initialEditorData: seed.editorData,
    isShareOnlyAccess: !!appRoles && !appRoles.dashboards,
    metadata,
    onSave,
    puckConfig,
    dispatch,
  };
}

// The route does not reload after a save, so the saved row is the newest one
// until the route loads a newer version, for example after a publish.
function useNewestDashboard(loadedDashboard: Dashboard.T): {
  dashboard: Dashboard.T;
  onDashboardSaved: (dashboard: Dashboard.T) => void;
} {
  const [savedDashboard, setSavedDashboard] = useState<Dashboard.T>();
  const isSavedRowNewer =
    savedDashboard?.id === loadedDashboard.id &&
    compareDashboardSeedVersions({
      incoming: savedDashboard,
      current: loadedDashboard,
    }) > 0;
  return {
    dashboard: isSavedRowNewer ? savedDashboard : loadedDashboard,
    onDashboardSaved: setSavedDashboard,
  };
}

/** Renders the dashboard editor and its persistence toolbar. */
export function DashboardEditorView({
  dashboard: loadedDashboard,
  workspaceSlug,
}: Readonly<Props>): ReactElement {
  const { dashboard, onDashboardSaved } = useNewestDashboard(loadedDashboard);
  const state = useDashboardEditorViewState({ dashboard, onDashboardSaved });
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
