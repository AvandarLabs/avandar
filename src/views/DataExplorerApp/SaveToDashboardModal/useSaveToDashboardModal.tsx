import { Model } from "@avandar/models";
import { useLingui } from "@lingui/react/macro";
import { Anchor } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { DashboardConfigs } from "$/models/Dashboard/DashboardConfig/DashboardConfigs";
import { DashboardClient } from "@/clients/dashboards/DashboardClient/DashboardClient";
import { getNuxWorkspaceArtifactsQueryKey } from "@/clients/NuxProgressClient/NuxProgressClient";
import { NuxEvents } from "@/components/Nux/NuxEvents/NuxEvents";
import { useCurrentUserProfile } from "@/hooks/users/useCurrentUserProfile";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { notifyError } from "@/utils/notifications/notify";
import { upgradeAvaPageData } from "@/views/DashboardApp/AvaPage/utils/upgradeAvaPageData";
import { createDataVizBlock } from "@/views/DataExplorerApp/SaveToDashboardModal/createDataVizBlock/createDataVizBlock";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { QueryResultColumnBindingRegistry } from "$/models/queries/QueryResultColumnBindings/QueryResultColumnBindings.types";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig";
import type { AvaPageGenericData } from "@/views/DashboardApp/AvaPage/AvaPage.types";

type Mode = "list" | "create";

type SaveToDashboardOptions = {
  columnBindings: QueryResultColumnBindingRegistry;
  rawSql: string;
  prompt: string | undefined;
  vizType: AvaVizConfig.Type;
  vizConfig: AvaVizConfig.T;
  workspaceSlug: string;
  onClose: () => void;
  forceCreateMode: boolean;
};

type SaveToDashboardModalState = {
  mode: Mode;
  enteredFromList: boolean;
  dashboardList: readonly Dashboard.T[];
  hasDashboards: boolean;
  isInitialLoading: boolean;
  isInsertingDashboard: boolean;
  isUpdatingDashboard: boolean;
  isMutating: boolean;
  onSwitchToCreate: () => void;
  onBackToList: (() => void) | undefined;
  onSaveToExisting: (targetDashboard: Dashboard.T) => void;
  onCreateAndSave: (trimmedName: string) => void;
};

function _buildAppendedDashboardConfig({
  targetDashboard,
  newBlock,
}: {
  targetDashboard: Dashboard.T;
  newBlock: ReturnType<typeof createDataVizBlock>;
}): Dashboard.T["config"] {
  const existingConfig = upgradeAvaPageData(
    targetDashboard.config as AvaPageGenericData,
  );
  return {
    ...existingConfig,
    content: [...(existingConfig.content ?? []), newBlock],
  } as Dashboard.T["config"];
}

function _buildSeededDashboardConfig({
  title,
  newBlock,
}: {
  title: string;
  newBlock: ReturnType<typeof createDataVizBlock>;
}): Dashboard.T["config"] {
  const baseConfig = DashboardConfigs.makeEmpty() as {
    root: { props: Record<string, unknown> };
    content: unknown[];
  };
  /* oxlint-disable-next-line avandar/no-double-assertion --
     The seeded Puck data holds DataVizDashboardBlock content, which TS cannot
     prove is the JSON-shaped Dashboard config type. */
  return {
    ...baseConfig,
    root: {
      ...baseConfig.root,
      props: { ...baseConfig.root.props, title },
    },
    content: [newBlock],
  } as unknown as Dashboard.T["config"];
}

type OpenDashboardToastFn = (
  dashboardId: Dashboard.Id,
  dashboardName: string,
  action: "added" | "created",
) => void;

type SaveToDashboardMutations = {
  insertDashboard: ReturnType<typeof DashboardClient.useInsert>[0];
  isInsertingDashboard: boolean;
  updateDashboard: ReturnType<typeof DashboardClient.useUpdate>[0];
  isUpdatingDashboard: boolean;
};

function useOpenDashboardToast(workspaceSlug: string): OpenDashboardToastFn {
  const { t } = useLingui();
  const navigate = useNavigate();

  return (
    dashboardId: Dashboard.Id,
    dashboardName: string,
    action: "added" | "created",
  ): void => {
    const title =
      action === "added"
        ? t`Added to "${dashboardName}"`
        : t`Created "${dashboardName}"`;
    notifications.show({
      color: "green",
      title,
      message: (
        <Anchor
          size="sm"
          onClick={() => {
            navigate({
              to: "/$workspaceSlug/dashboards/edit/$dashboardId",
              params: { workspaceSlug, dashboardId },
            });
          }}
        >
          {t`Open dashboard`}
        </Anchor>
      ),
    });
  };
}

/** Saves changes to an existing dashboard, then opens it. */
function useUpdateDashboardMutation({
  showOpenDashboardToast,
  onClose,
}: {
  showOpenDashboardToast: OpenDashboardToastFn;
  onClose: () => void;
}): Pick<SaveToDashboardMutations, "updateDashboard" | "isUpdatingDashboard"> {
  const { t } = useLingui();
  const [updateDashboard, isUpdatingDashboard] = DashboardClient.useUpdate({
    queriesToInvalidate: [DashboardClient.QueryKeys.getAll()],
    onSuccess: (updatedDashboard) => {
      showOpenDashboardToast(
        updatedDashboard.id,
        updatedDashboard.name,
        "added",
      );
      onClose();
    },
    onError: (error) => {
      notifyError(t`Failed to save to dashboard: ${error.message}`);
    },
  });
  return { updateDashboard, isUpdatingDashboard };
}

function useSaveToDashboardMutations({
  workspaceSlug,
  onClose,
}: {
  workspaceSlug: string;
  onClose: () => void;
}): SaveToDashboardMutations {
  const { t } = useLingui();
  const showOpenDashboardToast = useOpenDashboardToast(workspaceSlug);

  const [insertDashboard, isInsertingDashboard] = DashboardClient.useInsert({
    queriesToInvalidate: [
      DashboardClient.QueryKeys.getAll(),
      getNuxWorkspaceArtifactsQueryKey(),
    ],
    onSuccess: (createdDashboard) => {
      showOpenDashboardToast(
        createdDashboard.id,
        createdDashboard.name,
        "created",
      );
      // Advances the onboarding tutorial's `build_dashboard` milestone and
      // passes the new id to the `share_dashboard` step.
      NuxEvents.emit("dashboard.created", { dashboardId: createdDashboard.id });
      onClose();
    },
    onError: (error) => {
      notifyError(t`Failed to create dashboard: ${error.message}`);
    },
  });

  const updateMutation = useUpdateDashboardMutation({
    showOpenDashboardToast,
    onClose,
  });

  return {
    insertDashboard,
    isInsertingDashboard,
    ...updateMutation,
  };
}

function useSaveToDashboardMode({
  forceCreateMode,
  isInitialLoading,
  hasDashboards,
}: {
  forceCreateMode: boolean;
  isInitialLoading: boolean;
  hasDashboards: boolean;
}): Pick<
  SaveToDashboardModalState,
  "mode" | "enteredFromList" | "onSwitchToCreate" | "onBackToList"
> {
  // Default mode: "create" when the user has zero dashboards (or while
  // loading), otherwise show the list first. `forceCreateMode` always wins.
  const [mode, setMode] = useState<Mode>(
    forceCreateMode || !hasDashboards ? "create" : "list",
  );
  const [enteredFromList, setEnteredFromList] = useState(false);

  // Auto-switch to list mode the first render after dashboards finish loading
  // if we initialized assuming empty while the query was in-flight.
  if (
    !forceCreateMode &&
    !isInitialLoading &&
    hasDashboards &&
    mode === "create" &&
    !enteredFromList
  ) {
    setMode("list");
  }

  return {
    mode,
    enteredFromList,
    onSwitchToCreate: () => {
      setEnteredFromList(true);
      setMode("create");
    },
    onBackToList:
      !forceCreateMode && enteredFromList
        ? () => {
            setEnteredFromList(false);
            setMode("list");
          }
        : undefined,
  };
}

/** Appends the new block to the existing dashboard the user picked. */
function _buildOnSaveToExisting({
  options,
  mutations,
}: {
  options: SaveToDashboardOptions;
  mutations: SaveToDashboardMutations;
}): (targetDashboard: Dashboard.T) => void {
  return (targetDashboard) => {
    if (!options.columnBindings) {
      return;
    }
    const newBlock = createDataVizBlock(options);
    mutations.updateDashboard({
      id: targetDashboard.id,
      data: {
        config: _buildAppendedDashboardConfig({ targetDashboard, newBlock }),
      },
    });
  };
}

function useSaveToDashboardHandlers({
  options,
  userProfile,
  mutations,
}: {
  options: SaveToDashboardOptions;
  userProfile: ReturnType<typeof useCurrentUserProfile>[0];
  mutations: SaveToDashboardMutations;
}): Pick<SaveToDashboardModalState, "onSaveToExisting" | "onCreateAndSave"> {
  const { t } = useLingui();
  const workspace = useCurrentWorkspace();

  const onSaveToExisting = _buildOnSaveToExisting({ options, mutations });

  const onCreateAndSave = (trimmedName: string) => {
    if (!userProfile) {
      notifyError(t`Your user profile is not loaded yet. Please retry.`);
      return;
    }
    if (!options.columnBindings) {
      return;
    }
    const newBlock = createDataVizBlock(options);
    const now = new Date();
    mutations.insertDashboard({
      data: Model.make("Dashboard", {
        workspaceId: workspace.id,
        ownerId: userProfile.userId,
        ownerProfileId: userProfile.profileId,
        name: trimmedName,
        description: undefined,
        slug: undefined,
        config: _buildSeededDashboardConfig({ title: trimmedName, newBlock }),
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      }),
    });
  };

  return { onSaveToExisting, onCreateAndSave };
}

/** Coordinates dashboard listing, mode transitions, and save mutations. */
export function useSaveToDashboardModal(
  options: SaveToDashboardOptions,
): SaveToDashboardModalState {
  const workspace = useCurrentWorkspace();
  const [userProfile, isLoadingUserProfile] = useCurrentUserProfile();
  const dashboardsWhere = userProfile
    ? {
        workspace_id: { eq: workspace.id },
        owner_id: { eq: userProfile.userId },
      }
    : undefined;
  const [dashboards, isLoadingDashboards] = DashboardClient.useGetAll({
    where: dashboardsWhere,
    useQueryOptions: { enabled: dashboardsWhere !== undefined },
  });
  const isInitialLoading = isLoadingUserProfile || isLoadingDashboards;
  const dashboardList = useMemo(() => {
    return dashboards ?? [];
  }, [dashboards]);
  const hasDashboards = dashboardList.length > 0;
  const modeState = useSaveToDashboardMode({
    forceCreateMode: options.forceCreateMode,
    isInitialLoading,
    hasDashboards,
  });
  const mutations = useSaveToDashboardMutations({
    workspaceSlug: options.workspaceSlug,
    onClose: options.onClose,
  });
  const handlers = useSaveToDashboardHandlers({
    options,
    userProfile,
    mutations,
  });

  return {
    ...modeState,
    dashboardList,
    hasDashboards,
    isInitialLoading,
    isInsertingDashboard: mutations.isInsertingDashboard,
    isUpdatingDashboard: mutations.isUpdatingDashboard,
    isMutating: mutations.isInsertingDashboard || mutations.isUpdatingDashboard,
    ...handlers,
  };
}
