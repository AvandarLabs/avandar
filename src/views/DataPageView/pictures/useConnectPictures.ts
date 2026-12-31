import { useLayoutEffect } from "react";
import type { User } from "$/models/User/User";
import type { DataPageIdentity } from "@/views/DataPageView/DataPageView";
import type { DataPageSaving } from "@/views/DataPageView/storage/useDataPageSaving/useDataPageSaving";
import type { Editor } from "@tiptap/core";

/** Binds picture uploads to the page and account that opened this editor. */
export function useConnectPictures(options: { editor: Editor; page: DataPageIdentity | undefined; expectedAccountId: User.Id | undefined; getSavingSnapshot: DataPageSaving["getSnapshot"] }): void {
  const { editor, page, expectedAccountId, getSavingSnapshot } = options;
  useLayoutEffect(() => {
    editor.storage.pictureFiles.dataPageId = page?.dataPageId;
    editor.storage.pictureFiles.expectedAccountId = expectedAccountId;
    editor.storage.pictureFiles.getSavingStatus = () => getSavingSnapshot().status;
  }, [editor, page?.dataPageId, expectedAccountId, getSavingSnapshot]);
}
