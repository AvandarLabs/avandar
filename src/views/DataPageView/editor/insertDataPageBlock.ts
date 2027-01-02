import { NodeSelection, Selection } from "@tiptap/pm/state";
import { Transform } from "@tiptap/pm/transform";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { fillOpenSpot } from "@/views/DataPageView/layout/BlockMoves/fillOpenSpot";
import { CanvasItems } from "@/views/DataPageView/layout/CanvasItems/CanvasItems";
import { PageRows } from "@/views/DataPageView/layout/PageRows/PageRows";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";

/** Puts the caret in the first line of a block, or selects one without any. */
function _selectInserted(options: { tr: Transaction; position: number }): void {
  const { tr, position } = options;
  const node = tr.doc.nodeAt(position)!;
  const hasLines = node.isTextblock || node.childCount > 0;
  tr.setSelection(
    node.isAtom || !hasLines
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
 * row or box. The add menu and the choices on a blank page use it. Returns
 * undefined if insertion would invalidate carried blocks.
 */
export function insertDataPageBlock(
  tr: Transaction,
  options: Readonly<{ block: DataPageDocument.Block; position: number }>,
): number | undefined {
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
    return undefined;
  }
  // Asked for text, a blank line is already there to write in.
  const isAlreadyThere =
    isBlank &&
    node.content.size === 0 &&
    current.hasMarkup(node.type, { ...node.attrs, id: current.attrs.id });
  if (!isAlreadyThere) {
    if (PageRows.isOpenSpot($position.parent)) {
      fillOpenSpot(tr, { position, node, preserveHeight: true });
    } else {
      tr.replaceWith(start, end, node);
    }
    CanvasItems.makeRoomFor({ tr, position: start });
  }
  _selectInserted({ tr, position: start });
  return start;
}
