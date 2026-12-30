import { Model } from "@avandar/models";
import { useLingui } from "@lingui/react/macro";
import { Anchor } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { DataPageClient } from "@/clients/dataPages/DataPageClient/DataPageClient";
import { DataPageSaveOrder } from "@/clients/dataPages/DataPageSaveOrder/DataPageSaveOrder";
import { useCurrentUserProfile } from "@/hooks/users/useCurrentUserProfile";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { notifyError } from "@/utils/notifications/notify";
import { upgradeAvaPageData } from "@/views/DataPagesApp/AvaPage/utils/upgradeAvaPageData";
import { MapPBlockDataPageConfigs } from "@/views/GisApp/export/AddMapToDataPageModal/MapPBlockDataPageConfigs/MapPBlockDataPageConfigs";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { DataPage } from "$/models/DataPage/DataPage";
import type {
  AvaPageData,
  AvaPageGenericData,
} from "@/views/DataPagesApp/AvaPage/AvaPage.types";

type Options = Readonly<{
  mapId: AvaMap.Id;
  workspaceSlug: string;
  onClose: () => void;
}>;

type AddMapToDataPageActions = {
  /** Appends a Map block for this map to `data_page` and saves it. */
  addToDataPage: (dataPage: DataPage.T) => void;

  /** Creates a data page named `dataPageName` that holds this map. */
  createDataPage: (dataPageName: string) => void;
  isAdding: boolean;
  isCreating: boolean;
};

type MapAddedToast = (
  options: Readonly<{ dataPageId: DataPage.Id; title: string }>,
) => void;

/** Stores page data as a data page's JSON config, as the explorer does. */
function _pageDataToDataPageConfig(
  pageData: AvaPageData,
): DataPage.T["config"] {
  return pageData as DataPage.T["config"];
}

/** A success toast whose link opens the data page in its editor. */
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
              to: "/$workspaceSlug/dashboards/edit/$dataPageId",
              params: { workspaceSlug, dataPageId: options.dataPageId },
            });
          }}
        >
          {t`Open dashboard`}
        </Anchor>
      ),
    });
  };
}

/** The mutation that creates a data page, closing the modal on success. */
function useInsertMapDataPage(options: Options) {
  const { t } = useLingui();
  const showMapAddedToast = useMapAddedToast(options.workspaceSlug);
  return DataPageClient.useInsert({
    queriesToInvalidate: [DataPageClient.QueryKeys.getAll()],
    onSuccess: (dataPage) => {
      showMapAddedToast({
        dataPageId: dataPage.id,
        title: t`Created "${dataPage.name}" with this map`,
      });
      options.onClose();
    },
    onError: (error) => {
      notifyError(t`Could not create the dashboard: ${error.message}`);
    },
  });
}

async function _writeMapAppend(options: {
  dataPage: DataPage.T;
  mapId: Options["mapId"];
  onUpdateError: (error: Error) => void;
  updateDataPage: ReturnType<typeof DataPageClient.useUpdate>[0];
}): Promise<void> {
  const { dataPage, mapId, onUpdateError, updateDataPage } = options;
  let latestDataPage: DataPage.T;
  try {
    latestDataPage =
      (await DataPageClient.getById({ id: dataPage.id })) ?? dataPage;
  } catch (error: unknown) {
    onUpdateError(error instanceof Error ? error : new Error(String(error)));
    return;
  }
  const pageData = MapPBlockDataPageConfigs.appendToPageData({
    pageData: upgradeAvaPageData(latestDataPage.config as AvaPageGenericData),
    mapId,
  });
  const variables = {
    id: dataPage.id,
    data: { config: _pageDataToDataPageConfig(pageData) },
  };
  try {
    if (updateDataPage.async) {
      await updateDataPage.async(variables);
    } else {
      await updateDataPage(variables);
    }
  } catch {
    // Mutation errors are handled by onUpdateError.
  }
}

/** The mutation that saves a data page, closing the modal on success. */
function useUpdateMapDataPage(
  options: Options,
): Pick<AddMapToDataPageActions, "addToDataPage" | "isAdding"> {
  const { t } = useLingui();
  const showMapAddedToast = useMapAddedToast(options.workspaceSlug);
  const [isQueueingAdd, setIsQueueingAdd] = useState(false);
  const onUpdateError = (error: Error): void => {
    notifyError(t`Could not add the map: ${error.message}`);
  };
  const [updateDataPage, isUpdating] = DataPageClient.useUpdate({
    queriesToInvalidate: [DataPageClient.QueryKeys.getAll()],
    onSuccess: (dataPage) => {
      showMapAddedToast({
        dataPageId: dataPage.id,
        title: t`Added this map to "${dataPage.name}"`,
      });
      options.onClose();
    },
    onError: onUpdateError,
  });
  const addToDataPage = (dataPage: DataPage.T): void => {
    setIsQueueingAdd(true);
    void DataPageSaveOrder.enqueueWrite({
      dataPageId: dataPage.id,
      write: () => {
        return _writeMapAppend({
          dataPage,
          mapId: options.mapId,
          onUpdateError,
          updateDataPage,
        });
      },
    })
      .finally(() => {
        setIsQueueingAdd(false);
      })
      .catch(() => {});
  };
  return { addToDataPage, isAdding: isUpdating || isQueueingAdd };
}

/**
 * Builds the `createDataPage` action: a new data page owned by the current
 * user, titled with its name and holding one Map block.
 */
function useCreateMapDataPage(
  options: Options,
): [createDataPage: (dataPageName: string) => void, isCreating: boolean] {
  const { t } = useLingui();
  const workspace = useCurrentWorkspace();
  const [userProfile] = useCurrentUserProfile();
  const [insertDataPage, isCreating] = useInsertMapDataPage(options);
  const createDataPage = (dataPageName: string): void => {
    if (!userProfile) {
      notifyError(t`Your user profile is not loaded yet. Please retry.`);
      return;
    }
    const now = new Date().toISOString();
    const pageData = MapPBlockDataPageConfigs.createPageData({
      dataPageName,
      mapId: options.mapId,
    });
    insertDataPage({
      data: Model.make("DataPage", {
        workspaceId: workspace.id,
        ownerId: userProfile.userId,
        ownerProfileId: userProfile.profileId,
        name: dataPageName,
        description: undefined,
        slug: undefined,
        config: _pageDataToDataPageConfig(pageData),
        createdAt: now,
        updatedAt: now,
      }),
    });
  };
  return [createDataPage, isCreating];
}

/**
 * Adds a map to one of the user's data pages, or creates a data page holding
 * it, then shows a toast that links to the data page editor.
 */
export function useAddMapToDataPage(
  options: Options,
): AddMapToDataPageActions {
  const updateActions = useUpdateMapDataPage(options);
  const [createDataPage, isCreating] = useCreateMapDataPage(options);
  return {
    ...updateActions,
    createDataPage,
    isCreating,
  };
}
