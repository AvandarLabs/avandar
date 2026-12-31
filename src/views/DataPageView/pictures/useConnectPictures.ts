import { useLayoutEffect } from "react";
import type { DataPageSaving } from "@/views/DataPageView/storage/useDataPageSaving/useDataPageSaving";
import type { Editor } from "@tiptap/core";

/** Lets picture upload events consult the editor's live saving status. */
export function useConnectPictures(
  options: Readonly<{
    editor: Editor;
    getSavingSnapshot: DataPageSaving["getSnapshot"];
  }>,
): void {
  const { editor, getSavingSnapshot } = options;
  useLayoutEffect(() => {
    editor.storage.pictureFiles.getSavingStatus = () => {
      return getSavingSnapshot().status;
    };
  }, [editor, getSavingSnapshot]);
}
