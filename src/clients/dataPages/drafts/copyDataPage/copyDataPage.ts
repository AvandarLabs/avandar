import { DataPagePictures } from "$/models/DataPage/DataPagePictures/DataPagePictures";
import { isDesktop } from "$/platform/isDesktop";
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
  selectTitle?: true;
};

/**
 * Saves a page copy with the source page's type by default, its publish
 * settings, and referenced pictures. An editor can pass its own page type
 * when keeping a version after an editing conflict.
 * In the browser, the account that opened the page is required for stored
 * pictures.
 */
export async function copyDataPage(
  options: Readonly<CopyDataPageOptions>,
): Promise<CopiedDataPage> {
  const { sourceDataPageId, document, expectedAccountId } = options;
  const fileIds =
    document === undefined
      ? []
      : DataPagePictures.getFileIdsFromDocument(document);
  const shouldCopyPictures = fileIds.length > 0 && !isDesktop();
  if (shouldCopyPictures && expectedAccountId === undefined) {
    throw new Error(
      "The account that opened the page is required to copy its pictures",
    );
  }
  const dataPageId = await DataPageDraftClient.createPageCopy(options);
  if (!shouldCopyPictures) {
    return { dataPageId, missingPictureCount: 0 };
  }
  const missing = await DataPagePictureClient.copyAll({
    from: sourceDataPageId,
    to: dataPageId,
    fileIds,
    expectedAccountId,
  });
  return { dataPageId, missingPictureCount: missing.length };
}
