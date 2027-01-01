import { useEffect, useState, useSyncExternalStore } from "react";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { getDataPageAttribute } from "@/views/DataPageView/editor/dataPageAttributes";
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
  /** Reads the actual saver state even before React renders an update. */
  getSnapshot: () => DataPageSavingState;
  /** Saves now if anything waits. */
  saveNow: () => Promise<SaveDataPageResult>;
  /** Changes wait until every returned release function has been called. */
  holdSaves: () => () => void;
};

function _saveBeforeUnload(
  options: Readonly<{
    event: BeforeUnloadEvent;
    saver: ReturnType<typeof createDataPageSaver>;
    requiresClosingSaveConfirmation: boolean;
  }>,
): void {
  const { event, saver, requiresClosingSaveConfirmation } = options;
  if (saver.getSnapshot().status === "saved") {
    return;
  }
  // AppUpdateWait dispatches a synthetic event to check for unfinished work.
  if (
    !event.isTrusted ||
    !saver.saveWhileClosing("beforeunload") ||
    requiresClosingSaveConfirmation
  ) {
    event.preventDefault();
  }
}

function _attachPageLifecycle(
  options: Readonly<{
    saver: ReturnType<typeof createDataPageSaver>;
    refreshOfflineCopyWhileClosing: DataPageStore["refreshOfflineCopyWhileClosing"];
  }>,
): () => void {
  const { saver, refreshOfflineCopyWhileClosing } = options;
  const onPageHide = () => {
    refreshOfflineCopyWhileClosing?.();
    if (!saver.saveWhileClosing()) {
      void saver.saveNow().then(refreshOfflineCopyWhileClosing);
    }
  };
  const onPageShow = (event: PageTransitionEvent) => {
    if (event.persisted) {
      saver.markChanged();
    }
  };
  window.addEventListener("pagehide", onPageHide);
  window.addEventListener("pageshow", onPageShow);
  return () => {
    window.removeEventListener("pagehide", onPageHide);
    window.removeEventListener("pageshow", onPageShow);
  };
}

type AttachSaveListenersOptions = {
  editor: Editor;
  saver: ReturnType<typeof createDataPageSaver>;
  requiresClosingSaveConfirmation: boolean;
  refreshOfflineCopy: DataPageStore["refreshOfflineCopy"];
  refreshOfflineCopyWhileClosing: DataPageStore["refreshOfflineCopyWhileClosing"];
};

function _attachSaveListeners(options: AttachSaveListenersOptions): () => void {
  const {
    editor,
    saver,
    requiresClosingSaveConfirmation,
    refreshOfflineCopy,
    refreshOfflineCopyWhileClosing,
  } = options;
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
  const onOnline = () => {
    void saver.saveNow();
  };
  const onBeforeUnload = (event: BeforeUnloadEvent) => {
    _saveBeforeUnload({ event, saver, requiresClosingSaveConfirmation });
  };
  editor.on("update", onUpdate);
  document.addEventListener("visibilitychange", saveBeforeLeaving);
  window.addEventListener("online", onOnline);
  const removePageLifecycle = _attachPageLifecycle({
    saver,
    refreshOfflineCopyWhileClosing,
  });
  window.addEventListener("beforeunload", onBeforeUnload);
  return () => {
    editor.off("update", onUpdate);
    document.removeEventListener("visibilitychange", saveBeforeLeaving);
    window.removeEventListener("online", onOnline);
    removePageLifecycle();
    window.removeEventListener("beforeunload", onBeforeUnload);
    // Going to another view of the app neither hides nor closes the tab.
    saver.dispose();
    void saver.saveNow().then(refreshOfflineCopy);
  };
}

function useReadOnlyWhenSaveStops(
  options: Readonly<{ editor: Editor; status: DataPageSavingState["status"] }>,
): void {
  const { editor, status } = options;
  useEffect(
    function makeStoppedPageReadOnly() {
      if (status === "stale" || status === "refused") {
        editor.setEditable(false);
        editor.view.dom.setAttribute("aria-readonly", "true");
      }
    },
    [editor, status],
  );
}

function _readEditorPage(
  editor: Editor,
): ReturnType<Parameters<typeof createDataPageSaver>[0]["getPage"]> {
  return {
    document: DataPageEditorAdapter.fromEditor(
      AddLine.getCleanDoc(editor.view).toJSON(),
    ),
    pageType: getDataPageAttribute(editor.state, "pageType"),
  };
}

function usePageSaver({
  editor,
  store,
  revision,
}: Readonly<{ editor: Editor; store: DataPageStore; revision: number }>) {
  const [saver] = useState(() => {
    return createDataPageSaver({
      store: store,
      revision: revision,
      getPage: () => {
        return _readEditorPage(editor);
      },
    });
  });
  return saver;
}

type UseSaveLifecycleOptions = {
  editor: Editor;
  saver: ReturnType<typeof createDataPageSaver>;
  isReadOnly: boolean;
  requiresClosingSaveConfirmation: boolean;
  refreshOfflineCopy: DataPageStore["refreshOfflineCopy"];
  refreshOfflineCopyWhileClosing: DataPageStore["refreshOfflineCopyWhileClosing"];
};

function useSaveLifecycle({
  editor,
  saver,
  isReadOnly,
  requiresClosingSaveConfirmation,
  refreshOfflineCopy,
  refreshOfflineCopyWhileClosing,
}: Readonly<UseSaveLifecycleOptions>): void {
  useEffect(
    function registerSaveLifecycle() {
      if (isReadOnly) {
        return undefined;
      }
      return _attachSaveListeners({
        editor,
        saver,
        requiresClosingSaveConfirmation,
        refreshOfflineCopy,
        refreshOfflineCopyWhileClosing,
      });
    },
    [
      editor,
      saver,
      isReadOnly,
      requiresClosingSaveConfirmation,
      refreshOfflineCopy,
      refreshOfflineCopyWhileClosing,
    ],
  );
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
  const requiresClosingSaveConfirmation =
    options.store.requiresClosingSaveConfirmation === true;
  const { refreshOfflineCopy, refreshOfflineCopyWhileClosing } = options.store;
  const saver = usePageSaver({
    editor,
    store: options.store,
    revision: options.revision,
  });
  useSaveLifecycle({
    editor,
    saver,
    isReadOnly,
    requiresClosingSaveConfirmation,
    refreshOfflineCopy,
    refreshOfflineCopyWhileClosing,
  });
  const state = useSyncExternalStore(saver.subscribe, saver.getSnapshot);
  useReadOnlyWhenSaveStops({ editor, status: state.status });
  return {
    ...state,
    getSnapshot: saver.getSnapshot,
    saveNow: saver.saveNow,
    holdSaves: saver.holdSaves,
  };
}
