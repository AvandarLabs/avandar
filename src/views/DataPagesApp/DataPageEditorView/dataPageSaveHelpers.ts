import { DataPageSaveOrder } from "@/clients/dataPages/DataPageSaveOrder/DataPageSaveOrder";
import { DataPageColumnBindingPreparation } from "@/views/DataPagesApp/AvaPage/utils/DataPageColumnBindingPreparation/DataPageColumnBindingPreparation";
import { getDataPageTitleFromPuckData } from "@/views/DataPagesApp/DataPageEditorView/useDataPagePuckConfig/useDataPagePuckConfig";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { DataPageClient } from "@/clients/dataPages/DataPageClient/DataPageClient";
import type { AvaPageData } from "@/views/DataPagesApp/AvaPage/AvaPage.types";
import type { QueryClient } from "@tanstack/react-query";
import type { RefObject } from "react";

/** Result tuple returned by `DataPageClient.useUpdate`. */
export type DataPageUpdateMutationResult = ReturnType<
  typeof DataPageClient.useUpdate
>;

/** Snapshot of editor state captured when a save request is queued. */
export type PendingSaveSnapshot = {
  editorData: AvaPageData | undefined;
  sequence: number;
};

/** Options for preparing and saving a data page document in sequence. */
export type SavePreparedDataPageOptions = {
  savedData: AvaPageData;
  dataPageId: DataPage.Id;
  dataPageTitle: string;
  workspaceId: DataPage.T["workspaceId"];
  queryClient: QueryClient;
  pendingSavesRef: RefObject<WeakMap<object, PendingSaveSnapshot>>;
  editorSnapshot: AvaPageData | undefined;
  sequence: number;
  saveDataPage: DataPageUpdateMutationResult[0];
  notifySaveFailure: (error: unknown) => void;
};

async function _prepareDocumentForSave(
  options: Readonly<Omit<SavePreparedDataPageOptions, "sequence">>,
): Promise<
  | Awaited<
      ReturnType<typeof DataPageColumnBindingPreparation.prepareDocument>
    >
  | undefined
> {
  try {
    return await DataPageColumnBindingPreparation.prepareDocument({
      data: options.savedData,
      auth: { auth: "workspace", workspaceId: options.workspaceId },
      queryClient: options.queryClient,
    });
  } catch (error: unknown) {
    options.notifySaveFailure(error);
    return undefined;
  }
}

/** Assigns the next sequence number and queues a data page save. */
export function enqueueDataPageSave(
  options: Readonly<Omit<SavePreparedDataPageOptions, "sequence">>,
): void {
  DataPageSaveOrder.enqueueLatestSave({
    dataPageId: options.dataPageId,
    prepare: () => {
      return _prepareDocumentForSave(options);
    },
    commit: async (preparedData, sequence) => {
      const variables = {
        id: options.dataPageId,
        data: {
          name:
            getDataPageTitleFromPuckData(options.savedData) ??
            options.dataPageTitle,
          config: preparedData as DataPage.T["config"],
        },
      };
      options.pendingSavesRef.current.set(variables, {
        editorData: options.editorSnapshot,
        sequence,
      });
      if (options.saveDataPage.async) {
        await options.saveDataPage.async(variables);
      } else {
        await options.saveDataPage(variables);
      }
    },
  });
}

/** Waits for pending data page writes, with a ten-second deadline. */
export async function waitForDataPageSaves(
  dataPageId: DataPage.Id,
): Promise<void> {
  await DataPageSaveOrder.waitForSaves(dataPageId);
}
