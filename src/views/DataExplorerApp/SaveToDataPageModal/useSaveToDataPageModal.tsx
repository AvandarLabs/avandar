import { Model } from "@avandar/models";
import { useLingui } from "@lingui/react/macro";
import { Anchor } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { DataPageConfigs } from "$/models/DataPage/DataPageConfig/DataPageConfigs";
import { DataPageClient } from "@/clients/dataPages/DataPageClient/DataPageClient";
import { DataPageSaveOrder } from "@/clients/dataPages/DataPageSaveOrder/DataPageSaveOrder";
import { isNewFormatConfig } from "@/clients/dataPages/drafts/isNewFormatConfig/isNewFormatConfig";
import { getNuxWorkspaceArtifactsQueryKey } from "@/clients/NuxProgressClient/NuxProgressClient";
import { NuxEvents } from "@/components/Nux/NuxEvents/NuxEvents";
import { useCurrentUserProfile } from "@/hooks/users/useCurrentUserProfile";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { notifyError } from "@/utils/notifications/notify";
import { createDataVizBlock } from "@/views/DataExplorerApp/SaveToDataPageModal/createDataVizBlock/createDataVizBlock";
import { upgradeAvaPageData } from "@/views/DataPagesApp/AvaPage/utils/upgradeAvaPageData";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { QueryResultColumnBindingRegistry } from "$/models/queries/QueryResultColumnBindings/QueryResultColumnBindings.types";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig";
import type { AvaPageGenericData } from "@/views/DataPagesApp/AvaPage/AvaPage.types";

type Mode = "list" | "create";

type SaveToDataPageOptions = {
  columnBindings: QueryResultColumnBindingRegistry;
  rawSql: string;
  prompt: string | undefined;
  vizType: AvaVizConfig.Type;
  vizConfig: AvaVizConfig.T;
  workspaceSlug: string;
  onClose: () => void;
  forceCreateMode: boolean;
};

type SaveToDataPageModalState = {
  mode: Mode;
  enteredFromList: boolean;
  dataPageList: readonly DataPage.T[];
  hasDataPages: boolean;
  isInitialLoading: boolean;
  isInsertingDataPage: boolean;
  isUpdatingDataPage: boolean;
  isMutating: boolean;
  onSwitchToCreate: () => void;
  onBackToList: (() => void) | undefined;
  onSaveToExisting: (targetDataPage: DataPage.T) => void;
  onCreateAndSave: (trimmedName: string) => void;
};

function _buildAppendedDataPageConfig({
  targetDataPage,
  newBlock,
}: {
  targetDataPage: DataPage.T;
  newBlock: ReturnType<typeof createDataVizBlock>;
}): DataPage.T["config"] {
  const existingConfig = upgradeAvaPageData(
    targetDataPage.config as AvaPageGenericData,
  );
  return {
    ...existingConfig,
    content: [...(existingConfig.content ?? []), newBlock],
  } as DataPage.T["config"];
}

function _buildSeededDataPageConfig({
  title,
  newBlock,
}: {
  title: string;
  newBlock: ReturnType<typeof createDataVizBlock>;
}): DataPage.T["config"] {
  const baseConfig = DataPageConfigs.makeEmpty() as {
    root: { props: Record<string, unknown> };
    content: unknown[];
  };
  /* oxlint-disable-next-line avandar/no-double-assertion --
     The seeded Puck data holds DataVizDataPageBlock content, which TS cannot
     prove is the JSON-shaped Data page config type. */
  return {
    ...baseConfig,
    root: {
      ...baseConfig.root,
      props: { ...baseConfig.root.props, title },
    },
    content: [newBlock],
  } as unknown as DataPage.T["config"];
}

type OpenDataPageToastFn = (
  dataPageId: DataPage.Id,
  dataPageName: string,
  action: "added" | "created",
) => void;

type SaveToExistingDataPage = (
  params: Readonly<{
    targetDataPage: DataPage.T;
    newBlock: ReturnType<typeof createDataVizBlock>;
  }>,
) => void;

type SaveToDataPageMutations = {
  insertDataPage: ReturnType<typeof DataPageClient.useInsert>[0];
  isInsertingDataPage: boolean;
  saveToExistingDataPage: SaveToExistingDataPage;
  isUpdatingDataPage: boolean;
};

function useOpenDataPageToast(workspaceSlug: string): OpenDataPageToastFn {
  const { t } = useLingui();
  const navigate = useNavigate();

  return (
    dataPageId: DataPage.Id,
    dataPageName: string,
    action: "added" | "created",
  ): void => {
    const title =
      action === "added"
        ? t`Added to "${dataPageName}"`
        : t`Created "${dataPageName}"`;
    notifications.show({
      color: "green",
      title,
      message: (
        <Anchor
          size="sm"
          onClick={() => {
            navigate({
              to: "/$workspaceSlug/dashboards/edit/$dataPageId",
              params: { workspaceSlug, dataPageId },
            });
          }}
        >
          {t`Open dashboard`}
        </Anchor>
      ),
    });
  };
}

async function _writeDataPageAppend(options: {
  targetDataPage: DataPage.T;
  newBlock: ReturnType<typeof createDataVizBlock>;
  onUpdateError: (error: Error) => void;
  updateDataPage: ReturnType<typeof DataPageClient.useUpdate>[0];
}): Promise<void> {
  const { targetDataPage, newBlock, onUpdateError, updateDataPage } = options;
  let latestDataPage: DataPage.T;
  try {
    latestDataPage =
      (await DataPageClient.getById({ id: targetDataPage.id })) ??
      targetDataPage;
  } catch (error: unknown) {
    onUpdateError(error instanceof Error ? error : new Error(String(error)));
    return;
  }
  const config = _buildAppendedDataPageConfig({
    targetDataPage: latestDataPage,
    newBlock,
  });
  const variables = { id: targetDataPage.id, data: { config } };
  try {
    await (updateDataPage.async
      ? updateDataPage.async(variables)
      : updateDataPage(variables));
  } catch {
    // Mutation errors are handled by onUpdateError.
  }
}

/** Saves changes to an existing data page, then opens it. */
function useUpdateDataPageMutation({
  showOpenDataPageToast,
  onClose,
}: {
  showOpenDataPageToast: OpenDataPageToastFn;
  onClose: () => void;
}): Pick<
  SaveToDataPageMutations,
  "saveToExistingDataPage" | "isUpdatingDataPage"
> {
  const { t } = useLingui();
  const [isQueueingUpdate, setIsQueueingUpdate] = useState(false);
  const onUpdateError = (error: Error): void => {
    notifyError(t`Failed to save to dashboard: ${error.message}`);
  };
  const [updateDataPage, isUpdatingDataPage] = DataPageClient.useUpdate({
    queriesToInvalidate: [DataPageClient.QueryKeys.getAll()],
    onSuccess: (updated) => {
      showOpenDataPageToast(updated.id, updated.name, "added");
      onClose();
    },
    onError: onUpdateError,
  });
  const saveToExistingDataPage: SaveToExistingDataPage = (params) => {
    setIsQueueingUpdate(true);
    void DataPageSaveOrder.enqueueWrite({
      dataPageId: params.targetDataPage.id,
      write: () => {
        return _writeDataPageAppend({
          ...params,
          onUpdateError,
          updateDataPage,
        });
      },
    })
      .finally(() => {
        setIsQueueingUpdate(false);
      })
      .catch(() => {});
  };
  return {
    saveToExistingDataPage,
    isUpdatingDataPage: isUpdatingDataPage || isQueueingUpdate,
  };
}

function useSaveToDataPageMutations({
  workspaceSlug,
  onClose,
}: {
  workspaceSlug: string;
  onClose: () => void;
}): SaveToDataPageMutations {
  const { t } = useLingui();
  const showOpenDataPageToast = useOpenDataPageToast(workspaceSlug);
  const [insertDataPage, isInsertingDataPage] = DataPageClient.useInsert({
    queriesToInvalidate: [
      DataPageClient.QueryKeys.getAll(),
      getNuxWorkspaceArtifactsQueryKey(),
    ],
    onSuccess: (createdDataPage) => {
      showOpenDataPageToast(
        createdDataPage.id,
        createdDataPage.name,
        "created",
      );
      NuxEvents.emit("data_page.created", { dataPageId: createdDataPage.id });
      onClose();
    },
    onError: (error) => {
      notifyError(t`Failed to create dashboard: ${error.message}`);
    },
  });
  return {
    insertDataPage,
    isInsertingDataPage,
    ...useUpdateDataPageMutation({ showOpenDataPageToast, onClose }),
  };
}
function useSaveToDataPageMode({
  forceCreateMode,
  isInitialLoading,
  hasDataPages,
}: {
  forceCreateMode: boolean;
  isInitialLoading: boolean;
  hasDataPages: boolean;
}): Pick<
  SaveToDataPageModalState,
  "mode" | "enteredFromList" | "onSwitchToCreate" | "onBackToList"
> {
  const [mode, setMode] = useState<Mode>(
    forceCreateMode || !hasDataPages ? "create" : "list",
  );
  const [enteredFromList, setEnteredFromList] = useState(false);
  if (
    !forceCreateMode &&
    !isInitialLoading &&
    hasDataPages &&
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
function useSaveToDataPageHandlers({
  options,
  userProfile,
  mutations,
}: {
  options: SaveToDataPageOptions;
  userProfile: ReturnType<typeof useCurrentUserProfile>[0];
  mutations: SaveToDataPageMutations;
}): Pick<SaveToDataPageModalState, "onSaveToExisting" | "onCreateAndSave"> {
  const { t } = useLingui();
  const workspace = useCurrentWorkspace();
  const onSaveToExisting = (targetDataPage: DataPage.T): void => {
    if (options.columnBindings) {
      mutations.saveToExistingDataPage({
        targetDataPage,
        newBlock: createDataVizBlock(options),
      });
    }
  };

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
    mutations.insertDataPage({
      data: Model.make("DataPage", {
        workspaceId: workspace.id,
        ownerId: userProfile.userId,
        ownerProfileId: userProfile.profileId,
        name: trimmedName,
        description: undefined,
        slug: undefined,
        config: _buildSeededDataPageConfig({ title: trimmedName, newBlock }),
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      }),
    });
  };

  return { onSaveToExisting, onCreateAndSave };
}

function useLegacySaveTargets(
  dataPages: readonly DataPage.T[] | undefined,
): DataPage.T[] {
  return useMemo(() => {
    return (dataPages ?? []).filter((page) => {
      return !isNewFormatConfig(page.config);
    });
  }, [dataPages]);
}

/** Coordinates data page listing, mode transitions, and save mutations. */
export function useSaveToDataPageModal(
  options: SaveToDataPageOptions,
): SaveToDataPageModalState {
  const workspace = useCurrentWorkspace();
  const [userProfile, isLoadingUserProfile] = useCurrentUserProfile();
  const dataPagesWhere = userProfile
    ? {
        workspace_id: { eq: workspace.id },
        owner_id: { eq: userProfile.userId },
      }
    : undefined;
  const [dataPages, isLoadingDataPages] = DataPageClient.useGetAll({
    where: dataPagesWhere,
    useQueryOptions: { enabled: dataPagesWhere !== undefined },
  });
  const isInitialLoading = isLoadingUserProfile || isLoadingDataPages;
  const dataPageList = useLegacySaveTargets(dataPages);
  const hasDataPages = dataPageList.length > 0;
  const modeState = useSaveToDataPageMode({
    forceCreateMode: options.forceCreateMode,
    isInitialLoading,
    hasDataPages,
  });
  const mutations = useSaveToDataPageMutations({
    workspaceSlug: options.workspaceSlug,
    onClose: options.onClose,
  });
  const handlers = useSaveToDataPageHandlers({
    options,
    userProfile,
    mutations,
  });

  return {
    ...modeState,
    dataPageList,
    hasDataPages,
    isInitialLoading,
    isInsertingDataPage: mutations.isInsertingDataPage,
    isUpdatingDataPage: mutations.isUpdatingDataPage,
    isMutating: mutations.isInsertingDataPage || mutations.isUpdatingDataPage,
    ...handlers,
  };
}
