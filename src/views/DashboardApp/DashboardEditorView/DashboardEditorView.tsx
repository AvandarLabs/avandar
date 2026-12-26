import { useLingui } from "@lingui/react/macro";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DashboardClient } from "@/clients/dashboards/DashboardClient/DashboardClient";
import { useUserAppRoles } from "@/hooks/permissions/useUserAppRoles/useUserAppRoles";
import { notifyError, notifySuccess } from "@/utils/notifications/notify";
import { getVersionFromAvaPageData } from "@/views/DashboardApp/AvaPage/migrations/getVersionFromAvaPageData";
import { DashboardColumnBindingPreparation } from "@/views/DashboardApp/AvaPage/utils/DashboardColumnBindingPreparation/DashboardColumnBindingPreparation";
import { getAvaPageMetadataFromDashboard } from "@/views/DashboardApp/AvaPage/utils/getAvaPageMetadataFromDashboard/getAvaPageMetadataFromDashboard";
import { upgradeAvaPageData } from "@/views/DashboardApp/AvaPage/utils/upgradeAvaPageData";
import { DashboardEditorStateManager } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import { DashboardEditorContent } from "@/views/DashboardApp/DashboardEditorView/DashboardEditorContent";
import {
  getDashboardTitleFromPuckData,
  useDashboardPuckConfig,
} from "@/views/DashboardApp/DashboardEditorView/useDashboardPuckConfig/useDashboardPuckConfig";
import "@puckeditor/core/puck.css";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type { ReactElement } from "react";

type PendingSaveSnapshot = {
  editorData: AvaPageData | undefined;
  sequence: number;
};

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

type DashboardUpdateMutationResult = ReturnType<
  typeof DashboardClient.useUpdate
>;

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
        variables.id !== activeDashboardIdRef.current ||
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

type SavePreparedDashboardOptions = {
  savedData: AvaPageData;
  dashboardId: Dashboard.Id;
  dashboardTitle: string;
  workspaceId: Dashboard.T["workspaceId"];
  queryClient: ReturnType<typeof useQueryClient>;
  pendingSavesRef: React.RefObject<WeakMap<object, PendingSaveSnapshot>>;
  editorSnapshot: AvaPageData | undefined;
  sequence: number;
  saveDashboard: DashboardUpdateMutationResult[0];
  notifySaveFailure: (error: unknown) => void;
  latestSequenceByDashboard: Map<Dashboard.Id, number>;
  saveTailByDashboard: Map<Dashboard.Id, Promise<void>>;
};

async function _prepareAndSaveDashboard(
  options: Readonly<SavePreparedDashboardOptions>,
): Promise<void> {
  const { dashboardId, sequence, latestSequenceByDashboard, saveTailByDashboard } = options;
  const tail = saveTailByDashboard.get(dashboardId);
  if (tail) {
    await tail;
  }
  if (latestSequenceByDashboard.get(dashboardId) !== sequence) {
    return;
  }
  let preparedData: Awaited<ReturnType<typeof DashboardColumnBindingPreparation.prepareDocument>>;
  try {
    preparedData = await DashboardColumnBindingPreparation.prepareDocument({
      data: options.savedData,
      auth: { auth: "workspace", workspaceId: options.workspaceId },
      queryClient: options.queryClient,
    });
  } catch (error: unknown) {
    options.notifySaveFailure(error);
    return;
  }
  if (latestSequenceByDashboard.get(dashboardId) !== sequence) {
    return;
  }
  const variables = {
    id: dashboardId,
    data: {
      name: getDashboardTitleFromPuckData(options.savedData) ?? options.dashboardTitle,
      config: preparedData as Dashboard.T["config"],
    },
  };
  options.pendingSavesRef.current.set(variables, {
    editorData: options.editorSnapshot,
    sequence,
  });
  const mutation = (async () => {
    try {
      if (options.saveDashboard.async) {
        await options.saveDashboard.async(variables);
      } else {
        await options.saveDashboard(variables);
      }
    } catch {
      // Mutation errors are handled by the mutation hook.
    }
  })();
  saveTailByDashboard.set(dashboardId, mutation);
  await mutation;
  if (saveTailByDashboard.get(dashboardId) === mutation) {
    saveTailByDashboard.delete(dashboardId);
  }
}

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

function useSaveDashboard(
  options: Readonly<UseSaveDashboardOptions>,
): (savedData: AvaPageData) => void {
  const queryClient = useQueryClient();
  const notifySaveFailure = useNotifySaveFailure();
  const workspaceId = options.dashboard.workspaceId;
  const pendingSavesRef = useRef(new WeakMap<object, PendingSaveSnapshot>());
  const nextSaveSequenceRef = useRef(0);
  const latestSequenceByDashboardRef = useRef(new Map<Dashboard.Id, number>());
  const saveTailByDashboardRef = useRef(new Map<Dashboard.Id, Promise<void>>());
  const appliedSaveSequenceRef = useRef(0);
  const [saveDashboard] = useDashboardSaveMutation({
    dashboard: options.dashboard,
    savedMessage: options.savedMessage,
    dispatch: options.dispatch,
    pendingSavesRef,
    appliedSaveSequenceRef,
    onDashboardSaved: options.onDashboardSaved,
  });
  // Depends on the primitives, not on `options`: the caller builds that object
  // inline, so a new identity arrives on every render and the callback would
  // memoize nothing.
  const dashboardId = options.dashboard.id;
  const { dashboardTitle, editorData } = options;
  return useCallback(
    (savedData: AvaPageData): void => {
      const sequence = ++nextSaveSequenceRef.current;
      latestSequenceByDashboardRef.current.set(dashboardId, sequence);
      void _prepareAndSaveDashboard({
        savedData,
        dashboardId,
        dashboardTitle,
        workspaceId,
        queryClient,
        pendingSavesRef,
        editorSnapshot: editorData,
        sequence,
        latestSequenceByDashboard: latestSequenceByDashboardRef.current,
        saveTailByDashboard: saveTailByDashboardRef.current,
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
