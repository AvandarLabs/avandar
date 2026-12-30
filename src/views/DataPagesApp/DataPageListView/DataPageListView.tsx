import { Model } from "@avandar/models";
import { prop, where } from "@avandar/utils";
import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { IconPlus } from "@tabler/icons-react";
import { useNavigate } from "@tanstack/react-router";
import { useMemo } from "react";
import { DataPageConfigs } from "$/models/DataPage/DataPageConfig/DataPageConfigs";
import { DataPageClient } from "@/clients/dataPages/DataPageClient/DataPageClient";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { LocalDatasetClient } from "@/clients/datasets/LocalDatasetClient/LocalDatasetClient";
import { getNuxWorkspaceArtifactsQueryKey } from "@/clients/NuxProgressClient/NuxProgressClient";
import { AppSlate } from "@/components/layouts/AppSlate/AppSlate";
import { NuxEvents } from "@/components/Nux/NuxEvents/NuxEvents";
import { useCurrentUserProfile } from "@/hooks/users/useCurrentUserProfile";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { notifyDevAlert } from "@/utils/notifications/notifyDevAlert";
import { DataPageGrid } from "@/views/DataPagesApp/DataPageListView/DataPageGrid";
import { DataPageListEmptyState } from "@/views/DataPagesApp/DataPageListView/DataPageListEmptyState";
import { getDataPageOfflineStatus } from "@/views/DataPagesApp/DataPageListView/getDataPageOfflineStatus";
import { sortDataPagesForList } from "@/views/DataPagesApp/DataPageListView/sortDataPagesForList/sortDataPagesForList";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { UserId } from "$/models/User/User.types";
import type { UserProfile } from "$/models/User/UserProfile";
import type { DataPageOfflineStatus } from "@/views/DataPagesApp/DataPageListView/DataPageCard/DataPageCard";
import type { ReactNode } from "react";

type Props = {
  dataPages: DataPage.T[];
  workspaceSlug: string;
};

type DataPageListViewState = {
  orderedDataPages: DataPage.T[];
  /** `undefined` until the current user's profile lands. */
  currentUserId: UserId | undefined;
  isCreatePending: boolean;
  isCreateDisabled: boolean;
  getOfflineStatus: (dataPage: DataPage.T) => DataPageOfflineStatus;
  onCreateDataPage: () => void;
  onOpenDataPage: (dataPageId: string) => void;
};

/** A blank data page owned by the given profile, ready to insert. */
function _makeNewDataPage(
  options: Readonly<{
    workspaceId: DataPage.T["workspaceId"];
    userProfile: UserProfile.T;
    name: string;
  }>,
): DataPage.T<"Insert"> {
  const now = new Date();
  return Model.make("DataPage", {
    workspaceId: options.workspaceId,
    ownerId: options.userProfile.userId,
    ownerProfileId: options.userProfile.profileId,
    name: options.name,
    description: undefined,
    slug: undefined,
    // TODO(jpsyx): avoid coercing the type here
    config: DataPageConfigs.makeEmpty(),
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  });
}

function useDataPageOfflineStatusLookup({
  workspaceId,
  userId,
}: {
  workspaceId: DataPage.T["workspaceId"];
  userId: UserId | undefined;
}): (dataPage: DataPage.T) => DataPageOfflineStatus {
  const [workspaceDatasets = []] = DatasetClient.useGetAll(
    where("workspace_id", "eq", workspaceId),
  );
  // Dataset ids with parquet cached locally for the current user/workspace.
  const [localDatasets = []] = LocalDatasetClient.useGetAll({
    where: {
      userId: { eq: userId as UserId },
      workspaceId: { eq: workspaceId },
    },
    useQueryOptions: { enabled: !!userId },
  });
  const localDatasetIds = useMemo(() => {
    return new Set(localDatasets.map(prop("datasetId")));
  }, [localDatasets]);
  const workspaceDatasetIds = workspaceDatasets.map(prop("id"));

  return (dataPage) => {
    return getDataPageOfflineStatus({
      dataPage,
      workspaceDatasetIds,
      localDatasetIds,
    });
  };
}

function useCreateDataPageAction(
  options: Readonly<{
    workspaceId: DataPage.T["workspaceId"];
    userProfile: UserProfile.T | undefined;
    onOpenDataPage: (dataPageId: string) => void;
  }>,
): { onCreateDataPage: () => void; isCreatePending: boolean } {
  const { t } = useLingui();
  // Creating one drops you straight into its editor, which is the same
  // destination a click on its card would reach.
  const [insertDataPage, isCreatePending] = DataPageClient.useInsert({
    queriesToInvalidate: [
      DataPageClient.QueryKeys.getAll(),
      getNuxWorkspaceArtifactsQueryKey(),
    ],
    onSuccess: (createdDataPage) => {
      NuxEvents.emit("data_page.created", {
        dataPageId: createdDataPage.id,
      });
      options.onOpenDataPage(createdDataPage.id);
    },
  });

  const onCreateDataPage = (): void => {
    if (!options.userProfile) {
      notifyDevAlert("User profile not loaded yet");
      return;
    }
    insertDataPage({
      data: _makeNewDataPage({
        workspaceId: options.workspaceId,
        userProfile: options.userProfile,
        name: t`Untitled dashboard`,
      }),
    });
  };

  return { onCreateDataPage, isCreatePending };
}

/** Queries, ordering and callbacks behind the data pages grid. */
function useDataPageListViewState(
  options: Readonly<Props>,
): DataPageListViewState {
  const { dataPages, workspaceSlug } = options;
  const navigate = useNavigate();
  const workspace = useCurrentWorkspace();
  const [userProfile, isLoadingUserProfile] = useCurrentUserProfile();
  const userId = userProfile?.userId;
  const getOfflineStatus = useDataPageOfflineStatusLookup({
    workspaceId: workspace.id,
    userId,
  });
  const onOpenDataPage = (dataPageId: string): void => {
    navigate({
      to: "/$workspaceSlug/dashboards/edit/$dataPageId",
      params: { workspaceSlug, dataPageId },
    });
  };
  const { onCreateDataPage, isCreatePending } = useCreateDataPageAction({
    workspaceId: workspace.id,
    userProfile,
    onOpenDataPage,
  });
  const orderedDataPages = useMemo(() => {
    return sortDataPagesForList({ dataPages, currentUserId: userId });
  }, [dataPages, userId]);

  return {
    orderedDataPages,
    currentUserId: userId,
    isCreatePending,
    isCreateDisabled: isLoadingUserProfile,
    getOfflineStatus,
    onCreateDataPage,
    onOpenDataPage,
  };
}

/** The workspace's data pages, as a grid of cards. */
export function DataPageListView({
  dataPages,
  workspaceSlug,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const state = useDataPageListViewState({ dataPages, workspaceSlug });

  return (
    <AppSlate
      title={t`Dashboards`}
      toolbarButtonSection={
        <Button
          leftSection={<IconPlus size={18} />}
          onClick={state.onCreateDataPage}
          size="compact-sm"
          variant="light"
          loading={state.isCreatePending}
          disabled={state.isCreateDisabled}
        >
          <Trans>Create a dashboard</Trans>
        </Button>
      }
      containerProps={{ p: "md" }}
    >
      {dataPages.length === 0 ? (
        <DataPageListEmptyState
          isCreatePending={state.isCreatePending}
          isCreateDisabled={state.isCreateDisabled}
          onCreateDataPage={state.onCreateDataPage}
        />
      ) : (
        <DataPageGrid
          dataPages={state.orderedDataPages}
          currentUserId={state.currentUserId}
          getOfflineStatus={state.getOfflineStatus}
          onOpenDataPage={state.onOpenDataPage}
        />
      )}
    </AppSlate>
  );
}
