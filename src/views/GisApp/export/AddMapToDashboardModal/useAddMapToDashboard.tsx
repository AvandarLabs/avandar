import { Model } from "@avandar/models";
import { useLingui } from "@lingui/react/macro";
import { Anchor } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { DashboardClient } from "@/clients/dashboards/DashboardClient/DashboardClient";
import { DashboardSaveOrder } from "@/clients/dashboards/DashboardSaveOrder/DashboardSaveOrder";
import { useCurrentUserProfile } from "@/hooks/users/useCurrentUserProfile";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { notifyError } from "@/utils/notifications/notify";
import { upgradeAvaPageData } from "@/views/DashboardApp/AvaPage/utils/upgradeAvaPageData";
import { MapPBlockDashboardConfigs } from "@/views/GisApp/export/AddMapToDashboardModal/MapPBlockDashboardConfigs/MapPBlockDashboardConfigs";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type {
  AvaPageData,
  AvaPageGenericData,
} from "@/views/DashboardApp/AvaPage/AvaPage.types";

type Options = Readonly<{
  mapId: AvaMap.Id;
  workspaceSlug: string;
  onClose: () => void;
}>;

type AddMapToDashboardActions = {
  /** Appends a Map block for this map to `dashboard` and saves it. */
  addToDashboard: (dashboard: Dashboard.T) => void;

  /** Creates a dashboard named `dashboardName` that holds this map. */
  createDashboard: (dashboardName: string) => void;
  isAdding: boolean;
  isCreating: boolean;
};

type MapAddedToast = (
  options: Readonly<{ dashboardId: Dashboard.Id; title: string }>,
) => void;

/** Stores page data as a dashboard's JSON config, as the explorer does. */
function _pageDataToDashboardConfig(
  pageData: AvaPageData,
): Dashboard.T["config"] {
  return pageData as Dashboard.T["config"];
}

/** A success toast whose link opens the dashboard in its editor. */
function useMapAddedToast(workspaceSlug: string): MapAddedToast {
  const { t } = useLingui();
  const navigate = useNavigate();
  return (options) => {
    notifications.show({
      color: "green",
      title: options.title,
      message: (
        <Anchor
          size="sm"
          onClick={() => {
            void navigate({
              to: "/$workspaceSlug/dashboards/edit/$dashboardId",
              params: { workspaceSlug, dashboardId: options.dashboardId },
            });
          }}
        >
          {t`Open dashboard`}
        </Anchor>
      ),
    });
  };
}

/** The mutation that creates a dashboard, closing the modal on success. */
function useInsertMapDashboard(options: Options) {
  const { t } = useLingui();
  const showMapAddedToast = useMapAddedToast(options.workspaceSlug);
  return DashboardClient.useInsert({
    queriesToInvalidate: [DashboardClient.QueryKeys.getAll()],
    onSuccess: (dashboard) => {
      showMapAddedToast({
        dashboardId: dashboard.id,
        title: t`Created "${dashboard.name}" with this map`,
      });
      options.onClose();
    },
    onError: (error) => {
      notifyError(t`Could not create the dashboard: ${error.message}`);
    },
  });
}

async function _writeMapAppend(options: {
  dashboard: Dashboard.T;
  mapId: Options["mapId"];
  onUpdateError: (error: Error) => void;
  updateDashboard: ReturnType<typeof DashboardClient.useUpdate>[0];
}): Promise<void> {
  const { dashboard, mapId, onUpdateError, updateDashboard } = options;
  let latestDashboard: Dashboard.T;
  try {
    latestDashboard =
      (await DashboardClient.getById({ id: dashboard.id })) ?? dashboard;
  } catch (error: unknown) {
    onUpdateError(error instanceof Error ? error : new Error(String(error)));
    return;
  }
  const pageData = MapPBlockDashboardConfigs.appendToPageData({
    pageData: upgradeAvaPageData(latestDashboard.config as AvaPageGenericData),
    mapId,
  });
  const variables = {
    id: dashboard.id,
    data: { config: _pageDataToDashboardConfig(pageData) },
  };
  try {
    if (updateDashboard.async) {
      await updateDashboard.async(variables);
    } else {
      await updateDashboard(variables);
    }
  } catch {
    // Mutation errors are handled by onUpdateError.
  }
}

/** The mutation that saves a dashboard, closing the modal on success. */
function useUpdateMapDashboard(
  options: Options,
): Pick<AddMapToDashboardActions, "addToDashboard" | "isAdding"> {
  const { t } = useLingui();
  const showMapAddedToast = useMapAddedToast(options.workspaceSlug);
  const [isQueueingAdd, setIsQueueingAdd] = useState(false);
  const onUpdateError = (error: Error): void => {
    notifyError(t`Could not add the map: ${error.message}`);
  };
  const [updateDashboard, isUpdating] = DashboardClient.useUpdate({
    queriesToInvalidate: [DashboardClient.QueryKeys.getAll()],
    onSuccess: (dashboard) => {
      showMapAddedToast({
        dashboardId: dashboard.id,
        title: t`Added this map to "${dashboard.name}"`,
      });
      options.onClose();
    },
    onError: onUpdateError,
  });
  const addToDashboard = (dashboard: Dashboard.T): void => {
    setIsQueueingAdd(true);
    void DashboardSaveOrder.enqueueWrite({
      dashboardId: dashboard.id,
      write: () => {
        return _writeMapAppend({
          dashboard,
          mapId: options.mapId,
          onUpdateError,
          updateDashboard,
        });
      },
    })
      .finally(() => {
        setIsQueueingAdd(false);
      })
      .catch(() => {});
  };
  return { addToDashboard, isAdding: isUpdating || isQueueingAdd };
}

/**
 * Builds the `createDashboard` action: a new dashboard owned by the current
 * user, titled with its name and holding one Map block.
 */
function useCreateMapDashboard(
  options: Options,
): [createDashboard: (dashboardName: string) => void, isCreating: boolean] {
  const { t } = useLingui();
  const workspace = useCurrentWorkspace();
  const [userProfile] = useCurrentUserProfile();
  const [insertDashboard, isCreating] = useInsertMapDashboard(options);
  const createDashboard = (dashboardName: string): void => {
    if (!userProfile) {
      notifyError(t`Your user profile is not loaded yet. Please retry.`);
      return;
    }
    const now = new Date().toISOString();
    const pageData = MapPBlockDashboardConfigs.createPageData({
      dashboardName,
      mapId: options.mapId,
    });
    insertDashboard({
      data: Model.make("Dashboard", {
        workspaceId: workspace.id,
        ownerId: userProfile.userId,
        ownerProfileId: userProfile.profileId,
        name: dashboardName,
        description: undefined,
        slug: undefined,
        config: _pageDataToDashboardConfig(pageData),
        createdAt: now,
        updatedAt: now,
      }),
    });
  };
  return [createDashboard, isCreating];
}

/**
 * Adds a map to one of the user's dashboards, or creates a dashboard holding
 * it, then shows a toast that links to the dashboard editor.
 */
export function useAddMapToDashboard(
  options: Options,
): AddMapToDashboardActions {
  const updateActions = useUpdateMapDashboard(options);
  const [createDashboard, isCreating] = useCreateMapDashboard(options);
  return {
    ...updateActions,
    createDashboard,
    isCreating,
  };
}
