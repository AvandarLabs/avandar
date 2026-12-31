import { DataPagePictures } from "$/models/DataPage/DataPagePictures/DataPagePictures";
import { isDesktop } from "$/platform/isDesktop";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { DataPageDraftClient } from "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient";
import { DataPagePictureClient } from "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";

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
  const fileIds =
    document === undefined ? [] : DataPagePictures.getFileIds(document);
  const shouldCopyPictures = fileIds.length > 0 && !isDesktop();
  let copyOptions = options;
  if (shouldCopyPictures && options.expectedAccountId === undefined) {
    const session = await AuthClient.getCurrentSession().catch(() => {
      return undefined;
    });
    if (session !== undefined) {
      copyOptions = { ...options, expectedAccountId: session.user.id as User.Id };
    }
  }
  const dataPageId = await DataPageDraftClient.createPageCopy(copyOptions);
  if (!shouldCopyPictures) {
    return { dataPageId, missingPictureCount: 0 };
  }
  const { expectedAccountId } = copyOptions;
  if (expectedAccountId === undefined) {
    return { dataPageId, missingPictureCount: fileIds.length };
  }
  const missing = await DataPagePictureClient.copyAll({
    from: sourceDataPageId,
    to: dataPageId,
    fileIds,
    expectedAccountId,
  });
  return { dataPageId, missingPictureCount: missing.length };
}
