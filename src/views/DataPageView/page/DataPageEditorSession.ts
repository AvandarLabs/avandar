import { useEditorState } from "@tiptap/react";
import { createContext, useContext } from "react";
import { getDataPageAttribute } from "@/views/DataPageView/editor/dataPageAttributes";
import type { CopiedDataPage } from "@/clients/dataPages/drafts/copyDataPage/copyDataPage";
import type { DataPageIdentity } from "@/views/DataPageView/DataPageView";
import type { DataPageAttributes } from "@/views/DataPageView/editor/dataPageAttributes";
import type { PageInteractions } from "@/views/DataPageView/editor/interactions/createPageInteractions";
import type { PictureUploads } from "@/views/DataPageView/pictures/PictureUploads/PictureUploads";
import type { HeldVersions } from "@/views/DataPageView/storage/HeldVersions/useHeldVersions";
import type { DataPageSaving } from "@/views/DataPageView/storage/useDataPageSaving/useDataPageSaving";
import type { WidgetHostRegistry } from "@/views/DataPageView/widgets/createWidgetHostRegistry/createWidgetHostRegistry";
import type { Editor } from "@tiptap/react";
import type { RefObject } from "react";

/** The loaded editor's save controls, kept by DataPageView across reloads. */
export type DataPageEditorGuardControls = {
  saving: DataPageSaving;
  pictures: PictureUploads;
  holdCurrentVersion: () => void;
  lockPage: () => () => void;
};

/** What every part of an open page shares. */
export type DataPageEditorSession = {
  startInTitle?: boolean | "select-all";
  /** Tracks the copy-title selection for this editor visit. */
  titleSelectAllConsumed: RefObject<boolean>;
  editor: Editor;
  widgetHosts: WidgetHostRegistry;

  /** What is being dragged, resized or chosen from the block menu. */
  interactions: PageInteractions;
  saving: DataPageSaving;
  page: DataPageIdentity | undefined;
  heldVersions: HeldVersions;
  onOpenCopy: ((copy: CopiedDataPage) => void) | undefined;
  askToDropHeldVersion: (id: string) => void;
  /** The leave question owns focus through its closing transition. */
  isLeaveDialogActive: boolean;

  /** The page is shown and cannot be changed or saved. */
  isReadOnly: boolean;
};

/** Set by `DataPageEditor` for everything inside it. */
export const DataPageEditorSessionContext = createContext<
  DataPageEditorSession | undefined
>(undefined);

/** The open page, for any part inside `DataPageEditor`. */
export function useDataPageEditorSession(): DataPageEditorSession {
  const session = useContext(DataPageEditorSessionContext);
  if (!session) {
    throw new Error("Only parts of an open data page can use its session");
  }
  return session;
}

/** A part of the open page that is not a block. Redraws when it changes. */
export function useDataPageAttribute<TName extends keyof DataPageAttributes>(
  name: TName,
): DataPageAttributes[TName] {
  const { editor } = useDataPageEditorSession();
  return useEditorState({
    editor,
    selector: () => {
      return getDataPageAttribute(editor.state, name);
    },
    equalityFn: Object.is,
  });
}
