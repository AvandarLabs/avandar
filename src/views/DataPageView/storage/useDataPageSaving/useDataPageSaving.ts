import { useEffect, useState, useSyncExternalStore } from "react";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { createDataPageSaver } from "@/views/DataPageView/storage/useDataPageSaving/createDataPageSaver";
import type {
  DataPageStore,
  SaveDataPageResult,
} from "@/views/DataPageView/storage/DataPageStore.types";
import type { DataPageSavingState } from "@/views/DataPageView/storage/useDataPageSaving/createDataPageSaver";
import type { Editor } from "@tiptap/react";

/** How far the open page is stored, and a way to store it at once. */
export type DataPageSaving = DataPageSavingState & {
  /** Saves now if anything waits. */
  saveNow: () => Promise<SaveDataPageResult>;
};

/**
 * Saves an open page as it changes, and at once when its tab is hidden or
 * closed. `DataPageEditor` uses it once per open page.
 */
export function useDataPageSaving(
  options: Readonly<{
    editor: Editor;
    store: DataPageStore;

    /** The revision that was loaded. */
    revision: number;
    isReadOnly: boolean;
  }>,
): DataPageSaving {
  const { editor, isReadOnly } = options;
  const [saver] = useState(() => {
    return createDataPageSaver({
      store: options.store,
      revision: options.revision,
      getDocument: () => {
        return DataPageEditorAdapter.fromEditor(editor.getJSON());
      },
    });
  });
  useEffect(() => {
    if (isReadOnly) {
      return undefined;
    }
    saver.resume();
    const saveBeforeLeaving = () => {
      if (document.visibilityState === "hidden") {
        void saver.saveNow();
      }
    };
    editor.on("update", saver.markChanged);
    document.addEventListener("visibilitychange", saveBeforeLeaving);
    window.addEventListener("pagehide", saver.saveNow);
    return () => {
      editor.off("update", saver.markChanged);
      document.removeEventListener("visibilitychange", saveBeforeLeaving);
      window.removeEventListener("pagehide", saver.saveNow);
      // Going to another view of the app neither hides nor closes the tab.
      saver.dispose();
      void saver.saveNow();
    };
  }, [editor, saver, isReadOnly]);
  const state = useSyncExternalStore(saver.subscribe, saver.getSnapshot);
  return { ...state, saveNow: saver.saveNow };
}
