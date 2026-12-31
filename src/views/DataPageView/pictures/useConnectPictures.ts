import { useLayoutEffect } from "react";
import type { User } from "$/models/User/User";
import type { DataPageIdentity } from "@/views/DataPageView/DataPageView";
import type { Editor } from "@tiptap/core";

/** Binds picture uploads to the page and account that opened this editor. */
export function useConnectPictures(options: { editor: Editor; page: DataPageIdentity | undefined; expectedAccountId: User.Id | undefined }): void {
  const { editor, page, expectedAccountId } = options;
  useLayoutEffect(() => {
    editor.storage.pictureFiles.dataPageId = page?.dataPageId;
    editor.storage.pictureFiles.expectedAccountId = expectedAccountId;
  }, [editor, page?.dataPageId, expectedAccountId]);
}
