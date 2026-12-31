import { Selection } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/core";

/**
 * Puts the caret at the start or the end of the page, or leaves it where it
 * is, and gives the page the focus at once. The editor's own focus command
 * waits a moment, in which the first letters would go somewhere else.
 */
export function focusDataPage(editor: Editor, at?: "start" | "end"): void {
  const { view } = editor;
  const { tr, doc } = view.state;
  if (at !== undefined) {
    const selection =
      at === "start" ? Selection.atStart(doc) : Selection.atEnd(doc);
    view.dispatch(tr.setSelection(selection).scrollIntoView());
  }
  view.focus();
}
