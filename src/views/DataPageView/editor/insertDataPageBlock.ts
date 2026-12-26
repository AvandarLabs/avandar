import { closeHistory } from "@tiptap/pm/history";
import { NodeSelection, Selection } from "@tiptap/pm/state";
import { Transform } from "@tiptap/pm/transform";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import type { Editor } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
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

function _hasLockedBlock(node: ProseMirrorNode): boolean {
  let found = node.type.name === "lockedBlock";
  node.descendants((child) => {
    if (child.type.name === "lockedBlock") {
      found = true;
    }
  });
  return found;
}

function _hasLockedIdConflict(options: {
  speculativeDoc: ProseMirrorNode;
  candidate: DataPageDocument.T;
}): boolean {
  const { speculativeDoc, candidate } = options;
  const lockedBlocks: DataPageDocument.Block[] = [];
  speculativeDoc.descendants((child) => {
    if (child.type.name === "lockedBlock") {
      lockedBlocks.push(child.attrs.block);
    }
  });
  const lockedIds: string[] = [];
  const lockedFilterIds = candidate.filters.map(({ id }) => {
    return id;
  });
  let lockedConflict = false;
  lockedBlocks.forEach((locked) => {
    const page = { ...DataPageDocument.makeEmpty(), blocks: [locked] };
    DataPageDocument.getIds(page).forEach((id) => {
      if (lockedIds.includes(id)) {
        lockedConflict = true;
      }
      lockedIds.push(id);
    });
    const parsed = DataPageDocument.fromJson(DataPageDocument.toJson(page));
    if (parsed.status === "ready") {
      DataPageDocument.getGadgetBlocks(parsed.document).forEach(
        ({ ownFilters = [] }) => {
          ownFilters.forEach(({ id }) => {
            if (lockedFilterIds.includes(id)) {
              lockedConflict = true;
            }
            lockedFilterIds.push(id);
          });
        },
      );
    }
  });
  return lockedConflict;
}

function _hasLockedInsertionProblem(options: {
  doc: ProseMirrorNode;
  start: number;
  end: number;
  node: ProseMirrorNode;
}): boolean {
  const { doc, start, end, node } = options;
  const currentPage = DataPageEditorAdapter.fromEditor(doc.toJSON());
  const speculative = new Transform(doc).replaceWith(start, end, node);
  const candidate = DataPageEditorAdapter.fromEditor(speculative.doc.toJSON());
  const lockedConflict = _hasLockedIdConflict({
    speculativeDoc: speculative.doc,
    candidate,
  });
  const beforeIds = DataPageDocument.getIds(currentPage);
  const afterIds = DataPageDocument.getIds(candidate);
  const introducedDuplicate = afterIds.some((id) => {
    const count = (ids: string[]) => {
      return ids.filter((value) => {
        return value === id;
      }).length;
    };
    return count(afterIds) > 1 && count(afterIds) > count(beforeIds);
  });
  const previousProblems = new Set(
    DataPageDocument.getStorageProblems(currentPage),
  );
  const newProblem = DataPageDocument.getStorageProblems(candidate).some(
    (problem) => {
      return !previousProblems.has(problem);
    },
  );
  return lockedConflict || introducedDuplicate || newProblem;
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
  const index = $position.index();
  if (!$position.parent.canReplaceWith(index, index, node.type)) {
    return insertDataPageBlock(tr, { block, position: $position.before() });
  }
  const current = tr.doc.nodeAt(position);
  const end = position + (current?.nodeSize ?? 0);
  const isBlank =
    current?.type.name === "paragraph" && current.content.size === 0;
  const start = isBlank ? position : end;
  if (
    _hasLockedBlock(node) &&
    _hasLockedInsertionProblem({ doc: tr.doc, start, end, node })
  ) {
    return position;
  }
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
