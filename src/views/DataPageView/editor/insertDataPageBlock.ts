import { closeHistory } from "@tiptap/pm/history";
import { NodeSelection, Selection } from "@tiptap/pm/state";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import type { Editor } from "@tiptap/core";
import type { Transaction } from "@tiptap/pm/state";

/** Selects a gadget as a whole, or puts the caret in the first line. */
function _selectInserted(options: { tr: Transaction; position: number }): void {
  const { tr, position } = options;
  const isAtom = tr.doc.nodeAt(position)?.isAtom ?? false;
  tr.setSelection(
    isAtom
      ? NodeSelection.create(tr.doc, position)
      : Selection.near(tr.doc.resolve(position), 1),
  );
}

/**
 * Adds a block to an open page, selects it, and returns where it landed. It
 * takes the place of a blank line that starts at `position`, and goes below
 * anything else. A block that a column or box cannot hold goes below the whole
 * row or box. The add menu, templates, and duplicating use it.
 */
export function insertDataPageBlock(
  tr: Transaction,
  options: Readonly<{ block: DataPageDocument.Block; position: number }>,
): number {
  const { block, position } = options;
  const { schema } = tr.doc.type;
  const $position = tr.doc.resolve(position);
  const place = $position.depth === 0 ? "page" : "cell";
  const node = schema.nodeFromJSON(
    DataPageEditorAdapter.toEditorBlock(block, place),
  );
  let hasLocked = node.type.name === "lockedBlock";
  node.descendants((child) => {
    if (child.type.name === "lockedBlock") {
      hasLocked = true;
    }
  });
  if (hasLocked) {
    const currentPage = DataPageEditorAdapter.fromEditor(tr.doc.toJSON());
    const candidate = { ...currentPage, blocks: [...currentPage.blocks, block] };
    if (
      DataPageDocument.getStorageProblems(candidate).length >
      DataPageDocument.getStorageProblems(currentPage).length
    ) {
      return position;
    }
  }
  const index = $position.index();
  if (!$position.parent.canReplaceWith(index, index, node.type)) {
    return insertDataPageBlock(tr, { block, position: $position.before() });
  }
  const current = tr.doc.nodeAt(position);
  const end = position + (current?.nodeSize ?? 0);
  const isBlank =
    current?.type.name === "paragraph" && current.content.size === 0;
  const start = isBlank ? position : end;
  tr.replaceWith(start, end, node);
  _selectInserted({ tr, position: start });
  return start;
}

/**
 * Adds a block at the end of the page, for callers without a place of their
 * own. It is an undo step of its own.
 */
export function appendDataPageBlock(
  editor: Editor,
  block: DataPageDocument.Block,
): void {
  const { tr, doc } = editor.state;
  const lastBlockSize = doc.lastChild?.nodeSize ?? 0;
  insertDataPageBlock(tr, {
    block,
    position: doc.content.size - lastBlockSize,
  });
  editor.view.dispatch(closeHistory(tr).scrollIntoView());
}
