import { NodeSelection } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";

/**
 * Selects the whole block that starts at `position` and focuses the page.
 * Handles and shortcuts call it first, so what they do always applies to the
 * selected block.
 */
export function selectDataPageBlock(view: EditorView, position: number): void {
  if (view.state.doc.nodeAt(position)) {
    const { tr, doc } = view.state;
    view.dispatch(tr.setSelection(NodeSelection.create(doc, position)));
  }
  view.focus();
}
