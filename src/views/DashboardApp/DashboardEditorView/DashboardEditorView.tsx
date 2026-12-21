import { useLingui } from "@lingui/react/macro";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { DashboardClient } from "@/clients/dashboards/DashboardClient/DashboardClient";
import { useUserAppRoles } from "@/hooks/permissions/useUserAppRoles/useUserAppRoles";
import { notifyError, notifySuccess } from "@/utils/notifications/notify";
import { getVersionFromAvaPageData } from "@/views/DashboardApp/AvaPage/migrations/getVersionFromAvaPageData";
import { DashboardColumnBindingPreparation } from "@/views/DashboardApp/AvaPage/utils/DashboardColumnBindingPreparation/DashboardColumnBindingPreparation";
import { getAvaPageMetadataFromDashboard } from "@/views/DashboardApp/AvaPage/utils/getAvaPageMetadataFromDashboard/getAvaPageMetadataFromDashboard";
import { upgradeAvaPageData } from "@/views/DashboardApp/AvaPage/utils/upgradeAvaPageData";
import { DashboardEditorStateManager } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import { useDashboardEditBridge } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridgeContext";
import { DashboardEditorContent } from "@/views/DashboardApp/DashboardEditorView/DashboardEditorContent";
import { useDashboardDocumentTitle } from "@/views/DashboardApp/useDashboardDocumentTitle";
import {
  getDashboardTitleFromPuckData,
  useDashboardPuckConfig,
} from "@/views/DashboardApp/DashboardEditorView/useDashboardPuckConfig/useDashboardPuckConfig";
import "@puckeditor/core/puck.css";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type { ReactElement } from "react";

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

/** The dashboard update mutation with cache invalidation. */
function useDashboardSaveMutation(
  dashboard: Readonly<Dashboard.T>,
): ReturnType<typeof DashboardClient.useUpdate> {
  return DashboardClient.useUpdate({
    queriesToInvalidate: [
      DashboardClient.QueryKeys.getAll(),
      DashboardClient.QueryKeys.getById({ id: dashboard.id }),
    ],
  });
}

type PrepareAndPersistDashboardOptions = {
  savedData: AvaPageData;
  dashboardId: Dashboard.Id;
  dashboardTitle: string;
  workspaceId: Dashboard.T["workspaceId"];
  queryClient: ReturnType<typeof useQueryClient>;
  saveAsync: ReturnType<typeof DashboardClient.useUpdate>[0]["async"];
};

async function _prepareAndPersistDashboard(
  options: PrepareAndPersistDashboardOptions,
): Promise<void> {
  const preparedData = await DashboardColumnBindingPreparation.prepareDocument({
    data: options.savedData,
    auth: { auth: "workspace", workspaceId: options.workspaceId },
    queryClient: options.queryClient,
  });
  await options.saveAsync({
    id: options.dashboardId,
    data: {
      name:
        getDashboardTitleFromPuckData(options.savedData) ??
        options.dashboardTitle,
      config: preparedData as Dashboard.T["config"],
    },
  });
}

type SaveDashboardOptions = Readonly<{
  dashboard: Dashboard.T;
  dashboardTitle: string;
  savedMessage: string;
  dispatch: ReturnType<typeof DashboardEditorStateManager.useDispatch>;
}>;

function useSaveDashboard(
  options: SaveDashboardOptions,
): (savedData: AvaPageData) => void {
  const queryClient = useQueryClient();
  const { t } = useLingui();
  const bridge = useDashboardEditBridge();
  const [saveDashboard] = useDashboardSaveMutation(options.dashboard);
  const { id: dashboardId, workspaceId } = options.dashboard;
  const { dashboardTitle, savedMessage, dispatch } = options;
  return useCallback(
    (savedData: AvaPageData): void => {
      const epoch = bridge.getRoute().epoch;
      void _prepareAndPersistDashboard({
        savedData,
        dashboardId,
        dashboardTitle,
        workspaceId,
        queryClient,
        saveAsync: saveDashboard.async,
      })
        .then(() => {
          notifySuccess(savedMessage);
          dispatch.markSaved({ dashboardId, epoch, savedData });
        })
        .catch((error: unknown) => {
          return notifyError(
            t`Failed to save dashboard: ${error instanceof Error ? error.message : String(error)}`,
          );
        });
    },
    [
      bridge,
      dashboardId,
      dashboardTitle,
      dispatch,
      queryClient,
      saveDashboard,
      savedMessage,
      t,
      workspaceId,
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
  dashboard: Readonly<Dashboard.T>,
): DashboardEditorViewState {
  const { t, i18n } = useLingui();
  const [appRoles] = useUserAppRoles();
  const dispatch = DashboardEditorStateManager.useDispatch();
  const { editorData, editorRevision, hasUnsavedChanges } =
    DashboardEditorStateManager.useState();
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
    savedMessage: t`Dashboard saved successfully!`,
    dispatch,
  });
  const metadata = useDashboardEditorMetadata(dashboard);
  return {
    dashboardTitle,
    editorData,
    editorRevision,
    hasUnsavedChanges,
    initialEditorData,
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
