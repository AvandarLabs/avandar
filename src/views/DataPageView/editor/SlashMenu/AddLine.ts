import { closeHistory, undo } from "@tiptap/pm/history";
import { Selection } from "@tiptap/pm/state";
import { removeDataPageBlock } from "@/views/DataPageView/editor/removeDataPageBlock";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";

const ADD_LINE_META = "dataPageAddLine";
type OpenLine = { doc: ProseMirrorNode; id: string | null; isNew: boolean };
const openLines = new WeakMap<EditorView, OpenLine>();

function _findPosition(options: {
  doc: ProseMirrorNode;
  id: string | null;
}): number | undefined {
  const { doc, id } = options;
  if (id === null) {
    return undefined;
  }
  let found: number | undefined;
  doc.descendants((node, position) => {
    if (node.attrs.id === id) {
      found = position;
      return false;
    }
    return found === undefined;
  });
  return found;
}

function _removeLine(options: {
  tr: Transaction;
  line: OpenLine;
}): Transaction {
  const { tr, line } = options;
  const position = _findPosition({ doc: tr.doc, id: line.id });
  if (position !== undefined && tr.doc.nodeAt(position)?.textContent === "/") {
    if (line.isNew) {
      removeDataPageBlock(tr, position);
    } else {
      tr.delete(position + 1, position + 2);
    }
  }
  return tr;
}

/** The line the plus beside a block makes to open the add menu in. */
export const AddLine = {
  /** Opens the add menu below a block, or in a blank line. */
  open: (view: EditorView, position: number): void => {
    const id: string | null = view.state.doc.nodeAt(position)?.attrs.id ?? null;
    AddLine.close({ view });
    const { tr, doc, schema } = view.state;
    const blockPosition = _findPosition({ doc, id }) ?? position;
    const node = doc.nodeAt(blockPosition);
    if (!node) {
      return;
    }
    const isBlank = node.type.name === "paragraph" && node.content.size === 0;
    const linePosition = isBlank
      ? blockPosition
      : blockPosition + node.nodeSize;
    if (!isBlank) {
      tr.insert(linePosition, schema.nodes.paragraph!.create());
    }
    tr.setSelection(Selection.near(tr.doc.resolve(linePosition + 1)));
    view.dispatch(
      closeHistory(
        tr.insertText("/").setMeta(ADD_LINE_META, true),
      ).scrollIntoView(),
    );
    openLines.set(view, {
      doc: view.state.doc,
      id: view.state.doc.nodeAt(linePosition)?.attrs.id ?? null,
      isNew: !isBlank,
    });
    view.focus();
  },
  /** Marks the menu line as used before inserting a chosen item. */
  chosen: (view: EditorView): void => {
    openLines.delete(view);
  },
  /** Removes an unused menu line while preserving subsequent edits. */
  close: ({ view }: Readonly<{ view: EditorView }>): void => {
    const line = openLines.get(view);
    openLines.delete(view);
    if (!line || view.isDestroyed) {
      return;
    }
    if (view.state.doc === line.doc) {
      const { $from } = view.state.selection;
      const isCaretInLine = $from.parent.textContent === "/";
      undo(view.state, (tr) => {
        const caret = tr.mapping.map($from.pos);
        view.dispatch(
          (isCaretInLine
            ? tr
            : tr.setSelection(Selection.near(tr.doc.resolve(caret)))
          ).setMeta(ADD_LINE_META, true),
        );
      });
      return;
    }
    const tr = _removeLine({ tr: view.state.tr, line });
    if (tr.docChanged) {
      view.dispatch(tr.setMeta(ADD_LINE_META, true));
    }
  },
  /** Returns whether a transaction only updates the temporary add line. */
  isTemporaryTransaction: (tr: Transaction): boolean => {
    return tr.getMeta(ADD_LINE_META) === true;
  },
  /** Returns the document with any unused temporary add line removed. */
  getCleanDoc: (view: EditorView): ProseMirrorNode => {
    const line = openLines.get(view);
    return line ? _removeLine({ tr: view.state.tr, line }).doc : view.state.doc;
  },
};
