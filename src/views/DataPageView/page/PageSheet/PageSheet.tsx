import {
  useDataPageAttribute,
  useDataPageEditorSession,
} from "@/views/DataPageView/page/DataPageEditorSession";
import { DataPageFrame } from "@/views/DataPageView/page/DataPageFrame/DataPageFrame";
import { PageFilterBar } from "@/views/DataPageView/page/filters/PageFilterBar/PageFilterBar";
import { PageBody } from "@/views/DataPageView/page/PageBody/PageBody";
import { PageHeader } from "@/views/DataPageView/page/PageHeader/PageHeader";
import type { Editor } from "@tiptap/react";
import type { KeyboardEvent, ReactNode } from "react";

function _isIndependentField(options: {
  target: EventTarget | null;
  editorDom: HTMLElement;
}): boolean {
  const { target, editorDom } = options;
  if (!(target instanceof HTMLElement) || target.matches("[data-page-title]")) {
    return false;
  }
  if (target.matches("input, textarea")) {
    return true;
  }
  const editable = target.closest("[contenteditable]");
  return (
    editable !== null &&
    editable.getAttribute("contenteditable") !== "false" &&
    editable !== editorDom
  );
}

/**
 * Undoes and redoes on the page when the keys are pressed outside its text,
 * for example in the title, or right after zooming a map. A field inside a
 * gadget keeps its own undo.
 */
function _onUndoKeys(options: { editor: Editor; event: KeyboardEvent }): void {
  const { editor, event } = options;
  const { target, key, shiftKey } = event;
  const isMod = event.metaKey || event.ctrlKey;
  const isUndo = isMod && !shiftKey && key.toLowerCase() === "z";
  const isRedo =
    isMod && ((shiftKey && key.toLowerCase() === "z") || key === "y");
  if (
    event.defaultPrevented ||
    _isIndependentField({ target, editorDom: editor.view.dom }) ||
    !(isUndo || isRedo)
  ) {
    return;
  }
  event.preventDefault();
  if (isRedo) {
    editor.commands.redo();
    return;
  }
  editor.commands.undo();
}

/** Everything of an open page that scrolls: its header, filters and blocks. */
export function PageSheet(): ReactNode {
  const { editor } = useDataPageEditorSession();
  const style = useDataPageAttribute("style");
  return (
    <DataPageFrame
      style={style}
      onKeyDown={(event) => {
        _onUndoKeys({ editor, event });
      }}
    >
      <PageHeader />
      <PageFilterBar />
      <PageBody />
    </DataPageFrame>
  );
}
