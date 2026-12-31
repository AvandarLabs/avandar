import { DataPagePictureClient } from "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient";
import type { DataPage } from "$/models/DataPage/DataPage";

/** Loads the stored pictures for one page, with its own cache identity. */
export type DataPagePictureSource = {
  id: string;
  load: (fileId: string) => Promise<Blob>;
};

/** Lets a draft editor load pictures by their file ID in the page's folder. */
export function createDraftPictureSource(
  options: Readonly<{ dataPageId: DataPage.Id }>,
): DataPagePictureSource {
  const { dataPageId } = options;
  return {
    id: `draft:${dataPageId}`,
    load: (fileId) => {
      return DataPagePictureClient.download({ dataPageId, fileId });
    },
  };
}
