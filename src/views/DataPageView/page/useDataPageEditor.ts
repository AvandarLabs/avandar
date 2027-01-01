import { useEditor } from "@tiptap/react";
import { useState } from "react";
import textCss from "@/views/DataPageView/blocks/TextBlocks.module.css";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { cleanPastedHtml } from "@/views/DataPageView/editor/cleanPastedHtml/cleanPastedHtml";
import { createDataPageExtensions } from "@/views/DataPageView/editor/createDataPageExtensions/createDataPageExtensions";
import { createPageInteractions } from "@/views/DataPageView/editor/interactions/createPageInteractions";
import { createWidgetHostRegistry } from "@/views/DataPageView/widgets/createWidgetHostRegistry/createWidgetHostRegistry";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { DataPageType } from "$/models/DataPage/DataPageType/DataPageType";
import type { PageInteractions } from "@/views/DataPageView/editor/interactions/createPageInteractions";
import type { PictureFilesOptions } from "@/views/DataPageView/pictures/PictureFilesExtension/PictureFilesExtension";
import type { WidgetHostRegistry } from "@/views/DataPageView/widgets/createWidgetHostRegistry/createWidgetHostRegistry";
import type { Editor } from "@tiptap/react";

/** Deleted gadgets kept alive, so undo brings them back as they were. */
const MAX_PARKED_HOSTS = 5;

const FOCUSABLE_SELECTOR =
  'button, input, select, textarea, a[href], [tabindex="0"]';

function _focusGadget(options: {
  widgetHosts: WidgetHostRegistry;
  blockId: string;
}): boolean {
  const { widgetHosts, blockId } = options;
  const host = widgetHosts.getSnapshot().find(({ block }) => {
    return block.id === blockId;
  });
  const body = host?.element.querySelector("[data-gadget-body]");
  const control =
    body?.querySelector<HTMLElement>(FOCUSABLE_SELECTOR) ??
    host?.element.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
  control?.focus();
  return control !== null && control !== undefined;
}

function _createEditorSetup(options: {
  document: DataPageDocument.T;
  pageType: DataPageType;
  onEnterTitle: () => void;
  pictureFiles: PictureFilesOptions;
}) {
  const widgetHosts = createWidgetHostRegistry({
    maxParkedHosts: MAX_PARKED_HOSTS,
  });
  const interactions = createPageInteractions();
  const content = DataPageEditorAdapter.toEditor(options.document);
  return {
    widgetHosts,
    interactions,
    content: {
      ...content,
      attrs: { ...content.attrs, pageType: options.pageType },
    },
    extensions: createDataPageExtensions({
      widgetHosts,
      interactions,
      onEnterTitle: options.onEnterTitle,
      pictureFiles: options.pictureFiles,
      onEnterGadget: (blockId) => {
        return _focusGadget({ widgetHosts, blockId });
      },
    }),
  };
}

type UseDataPageEditorOptions = {
  document: DataPageDocument.T;
  pageType: DataPageType;
  ariaLabel: string;
  isReadOnly: boolean;
  onEnterTitle: () => void;
  pictureFiles: PictureFilesOptions;
};

/**
 * Opens a page in an editor, along with the registry its live gadgets are in.
 * `DataPageEditor` uses it once per open page. Changing `document` later does
 * not replace what is being edited.
 */
export function useDataPageEditor(
  options: Readonly<UseDataPageEditorOptions>,
): {
  editor: Editor;
  widgetHosts: WidgetHostRegistry;
  interactions: PageInteractions;
} {
  const { ariaLabel, isReadOnly } = options;
  const [setup] = useState(() => {
    return _createEditorSetup(options);
  });
  const { widgetHosts, interactions, content, extensions } = setup;
  const editor = useEditor({
    extensions,
    content,
    editable: !isReadOnly,
    editorProps: {
      attributes: {
        "aria-label": ariaLabel,
        "aria-multiline": "true",
        "aria-readonly": String(isReadOnly),
        class: textCss.textBlocks ?? "",
        role: "textbox",
      },
      transformPastedHTML: cleanPastedHtml,
    },
    // In development React makes a second editor and drops it, so only gadgets
    // that no editor shows may go. The editor sets its own aside right after
    // this.
    onDestroy: () => {
      queueMicrotask(widgetHosts.clearParked);
    },
  });
  return { editor, widgetHosts, interactions };
}
