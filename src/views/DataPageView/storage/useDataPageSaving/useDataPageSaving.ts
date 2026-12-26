import { useEffect, useState, useSyncExternalStore } from "react";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine/AddLine";
import { createDataPageSaver } from "@/views/DataPageView/storage/useDataPageSaving/createDataPageSaver/createDataPageSaver";
import type {
  DataPageStore,
  SaveDataPageResult,
} from "@/views/DataPageView/storage/DataPageStore.types";
import type { DataPageSavingState } from "@/views/DataPageView/storage/useDataPageSaving/createDataPageSaver/createDataPageSaver";
import type { Transaction } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/react";

/** How far the open page is stored, and a way to store it at once. */
export type DataPageSaving = DataPageSavingState & {
  /** Saves now if anything waits. */
  saveNow: () => Promise<SaveDataPageResult>;
};

function _attachSaveListeners(options: {
  editor: Editor;
  saver: ReturnType<typeof createDataPageSaver>;
}): () => void {
  const { editor, saver } = options;
  saver.resume();
  const saveBeforeLeaving = () => {
    if (document.visibilityState === "hidden") {
      void saver.saveNow();
    }
  };
  const onUpdate = ({ transaction }: { transaction: Transaction }) => {
    if (!AddLine.isTemporaryTransaction(transaction)) {
      saver.markChanged();
    }
  };
  editor.on("update", onUpdate);
  document.addEventListener("visibilitychange", saveBeforeLeaving);
  window.addEventListener("pagehide", saver.saveNow);
  return () => {
    editor.off("update", onUpdate);
    document.removeEventListener("visibilitychange", saveBeforeLeaving);
    window.removeEventListener("pagehide", saver.saveNow);
    // Going to another view of the app neither hides nor closes the tab.
    saver.dispose();
    void saver.saveNow();
  };
}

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
        return DataPageEditorAdapter.fromEditor(
          AddLine.getCleanDoc(editor.view).toJSON(),
        );
      },
    });
  });
  useEffect(
    function registerSaveLifecycle() {
      if (isReadOnly) {
        return undefined;
      }
      return _attachSaveListeners({ editor, saver });
    },
    [editor, saver, isReadOnly],
  );
  const state = useSyncExternalStore(saver.subscribe, saver.getSnapshot);
  return { ...state, saveNow: saver.saveNow };
}
