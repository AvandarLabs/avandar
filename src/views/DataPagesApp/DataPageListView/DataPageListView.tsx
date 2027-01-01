import { Model } from "@avandar/models";
import { useMutation } from "@avandar/query-hooks";
import { prop, where } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useMemo } from "react";
import { DataPageConfigs } from "$/models/DataPage/DataPageConfig/DataPageConfigs";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { DataPageClient } from "@/clients/dataPages/DataPageClient/DataPageClient";
import { DataPageDraftClient } from "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient";
import { dataPageDraftKeys } from "@/clients/dataPages/drafts/dataPageDraftQueries";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { LocalDatasetClient } from "@/clients/datasets/LocalDatasetClient/LocalDatasetClient";
import { getNuxWorkspaceArtifactsQueryKey } from "@/clients/NuxProgressClient/NuxProgressClient";
import { AppSlate } from "@/components/layouts/AppSlate/AppSlate";
import { NuxEvents } from "@/components/Nux/NuxEvents/NuxEvents";
import { FeatureFlag, isFlagEnabled } from "@/config/FeatureFlagConfig";
import { useCurrentUserProfile } from "@/hooks/users/useCurrentUserProfile";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { Logger } from "@/utils/Logger";
import { notifyError } from "@/utils/notifications/notify";
import { notifyDevAlert } from "@/utils/notifications/notifyDevAlert";
import { DataPageGrid } from "@/views/DataPagesApp/DataPageListView/DataPageGrid";
import { DataPageListEmptyState } from "@/views/DataPagesApp/DataPageListView/DataPageListEmptyState";
import { getDataPageOfflineStatus } from "@/views/DataPagesApp/DataPageListView/getDataPageOfflineStatus";
import { sortDataPagesForList } from "@/views/DataPagesApp/DataPageListView/sortDataPagesForList/sortDataPagesForList";
import { CreateDashboardButton } from "./CreateDashboardButton";
import { NewDataPageList } from "./NewDataPageList";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { UserId } from "$/models/User/User.types";
import type { UserProfile } from "$/models/User/UserProfile";
import type { DataPageListProps } from "./NewDataPageList";
import type { DataPageOfflineStatus } from "@/views/DataPagesApp/DataPageListView/DataPageCard/DataPageCard";
import type { ReactNode } from "react";

type Props = DataPageListProps;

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

async function _createDataPage(
  options: Readonly<{
    workspaceId: DataPage.T["workspaceId"];
    userProfile: UserProfile.T;
    name: string;
  }>,
): Promise<DataPage.Id> {
  const { userProfile, name } = options;
  if (isFlagEnabled(FeatureFlag.EnableDataPages)) {
    return DataPageDraftClient.createPage({
      workspaceId: options.workspaceId,
      name,
      document: DataPageDocument.makeEmpty(),
      pageType: "blank",
    });
  }
  const created = await DataPageClient.insert({
    data: _makeNewDataPage({
      workspaceId: options.workspaceId,
      userProfile,
      name,
    }),
  });
  return created.id;
}

function _refreshPageLists(
  options: Readonly<{
    queryClient: ReturnType<typeof useQueryClient>;
    workspaceId: DataPage.T["workspaceId"];
  }>,
): void {
  const { queryClient, workspaceId } = options;
  // A lost response can hide a completed creation, so reread on failure
  // too.
  [
    DataPageClient.QueryKeys.getAll(),
    getNuxWorkspaceArtifactsQueryKey(),
    dataPageDraftKeys.summaries(workspaceId),
  ].forEach((queryKey) => {
    void queryClient.invalidateQueries({ queryKey });
  });
}

function useCreateDataPageAction(
  options: Readonly<{
    workspaceId: DataPage.T["workspaceId"];
    userProfile: UserProfile.T | undefined;
    onOpenDataPage: (dataPageId: string) => void;
  }>,
): { onCreateDataPage: () => void; isCreatePending: boolean } {
  const { t } = useLingui();
  const queryClient = useQueryClient();
  const [createPage, isCreatePending] = useMutation({
    mutationFn: (userProfile: UserProfile.T) => {
      return _createDataPage({
        workspaceId: options.workspaceId,
        userProfile,
        name: t`Untitled dashboard`,
      });
    },
    onSuccess: (dataPageId) => {
      NuxEvents.emit("data_page.created", { dataPageId });
      options.onOpenDataPage(dataPageId);
    },
    onError: (error) => {
      Logger.error(error, { devMsg: "A new data page could not be confirmed" });
      notifyError(
        typeof error === "object" &&
          error !== null &&
          "code" in error &&
          error.code === "42501"
          ? t`You can't create dashboards in this workspace. Ask your workspace admin for access.`
          : t`We couldn't confirm your dashboard was created. Check the dashboard list before trying again.`,
      );
    },
    onSettled: () => {
      _refreshPageLists({ queryClient, workspaceId: options.workspaceId });
    },
  });
  const onCreateDataPage = (): void => {
    if (!options.userProfile) {
      notifyDevAlert("User profile not loaded yet");
      return;
    }
    createPage(options.userProfile);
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
    onOpenDataPage: (dataPageId) => {
      void navigate({
        to: "/$workspaceSlug/dashboards/edit/$dataPageId",
        params: { workspaceSlug, dataPageId },
        state: { startInTitle: true },
      });
    },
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
export function DataPageListView(props: Readonly<Props>): ReactNode {
  const { dataPages, workspaceSlug } = props;
  const { t } = useLingui();
  const state = useDataPageListViewState({ dataPages, workspaceSlug });

  return (
    <AppSlate
      title={t`Dashboards`}
      toolbarButtonSection={
        <CreateDashboardButton
          onCreateDataPage={state.onCreateDataPage}
          isCreatePending={state.isCreatePending}
          isCreateDisabled={state.isCreateDisabled}
        />
      }
      containerProps={{ p: "md" }}
    >
      {isFlagEnabled(FeatureFlag.EnableDataPages) ? (
        <NewDataPageList {...props} state={state} />
      ) : dataPages.length === 0 ? (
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
