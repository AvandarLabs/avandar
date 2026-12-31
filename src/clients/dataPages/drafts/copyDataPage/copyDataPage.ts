import { DataPagePictures } from "$/models/DataPage/DataPagePictures/DataPagePictures";
import { DataPageDraftClient } from "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient";
import { DataPagePictureClient } from "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient";
import type { DataPage } from "$/models/DataPage/DataPage";

type CopyDataPageOptions = Parameters<
  typeof DataPageDraftClient.createPageCopy
>[0];

/** A stored copy and the count of referenced pictures unavailable in it. */
export type CopiedDataPage = {
  dataPageId: DataPage.Id;
  missingPictureCount: number;
};

/**
 * Saves a page copy with its publish settings and referenced pictures, for
 * example when an author keeps their own version after an editing conflict.
 */
export async function copyDataPage(
  options: Readonly<CopyDataPageOptions>,
): Promise<CopiedDataPage> {
  const { sourceDataPageId, document } = options;
  const dataPageId = await DataPageDraftClient.createPageCopy(options);
  const fileIds =
    document === undefined ? [] : DataPagePictures.getFileIds(document);
  if (fileIds.length === 0) {
    return { dataPageId, missingPictureCount: 0 };
  }
  const missing = await DataPagePictureClient.copyAll({
    from: sourceDataPageId,
    to: dataPageId,
    fileIds,
  });
  return { dataPageId, missingPictureCount: missing.length };
}
