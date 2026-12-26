import { closeHistory, undo } from "@tiptap/pm/history";
import { Selection } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";

/** Open pages whose add menu stands in a line that was made for it. */
const viewsWithAddLine = new WeakSet<EditorView>();

/** The line the plus beside a block makes to open the add menu in. */
export const AddLine = {
  /**
   * Opens the add menu below the block that starts at `position`, or in it
   * when it is a blank line.
   */
  open: (view: EditorView, position: number): void => {
    const { state } = view;
    const { tr, doc, schema } = state;
    const node = doc.nodeAt(position);
    if (!node) {
      return;
    }
    const isBlank = node.type.name === "paragraph" && node.content.size === 0;
    const linePosition = isBlank ? position : position + node.nodeSize;
    if (!isBlank) {
      tr.insert(linePosition, schema.nodes.paragraph!.create());
    }
    tr.setSelection(Selection.near(tr.doc.resolve(linePosition + 1)));
    viewsWithAddLine.add(view);
    view.dispatch(closeHistory(tr.insertText("/")).scrollIntoView());
    view.focus();
  },

  /** Marks the menu line as used before inserting a chosen item. */
  chosen: (view: EditorView): void => {
    viewsWithAddLine.delete(view);
  },

  /**
   * Takes the line away again when the menu closed and nothing was chosen or
   * typed. The caret stays where someone has put it meanwhile.
   */
  close: (options: Readonly<{ view: EditorView; text: string }>): void => {
    const { view, text } = options;
    const isUnused = viewsWithAddLine.delete(view) && text === "/";
    if (!isUnused || view.isDestroyed) {
      return;
    }
    const { $from } = view.state.selection;
    const isCaretInLine = $from.parent.textContent === "/";
    undo(view.state, (tr) => {
      const caret = tr.mapping.map($from.pos);
      view.dispatch(
        isCaretInLine
          ? tr
          : tr.setSelection(Selection.near(tr.doc.resolve(caret))),
      );
    });
  },
};
