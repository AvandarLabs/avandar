import { Fragment } from "@tiptap/pm/model";
import { liftListItem } from "@tiptap/pm/schema-list";
import { AllSelection, EditorState, TextSelection } from "@tiptap/pm/state";
import type { Node as ProseMirrorNode, ResolvedPos } from "@tiptap/pm/model";
import type { Selection, Transaction } from "@tiptap/pm/state";

function _findListedLine(tr: Transaction): number | undefined {
  const { from, to } = tr.selection;
  let found: number | undefined;
  tr.doc.nodesBetween(from, to, (node, position, parent) => {
    if (node.isTextblock && parent?.type.name === "listItem") {
      found ??= position + 1;
    }
    return found === undefined;
  });
  return found;
}

type MapLiftedSelectionOptions = {
  tr: Transaction;
  selection: Selection;
  parentPos: number;
  parentEnd: number;
  itemPos: number;
  itemEnd: number;
  trailingStart: number;
  newParent: ProseMirrorNode;
  newItem: ProseMirrorNode;
  item: ProseMirrorNode;
  suffixSize: number;
};

function _mapLiftedPosition(
  options: Omit<MapLiftedSelectionOptions, "tr" | "selection"> & { p: number },
): number {
  const {
    p,
    parentPos,
    parentEnd,
    itemPos,
    itemEnd,
    trailingStart,
    newParent,
    newItem,
    item,
    suffixSize,
  } = options;
  if (p < itemPos) {
    return p;
  }
  if (p <= itemEnd) {
    return parentPos + newParent.nodeSize + p - itemPos;
  }
  if (p < trailingStart) {
    return parentPos + newParent.nodeSize + 2 + item.content.size + p - itemEnd;
  }
  if (p < parentEnd) {
    return (
      parentPos +
      newParent.nodeSize +
      1 +
      item.content.size +
      suffixSize +
      p -
      trailingStart
    );
  }
  return p + newParent.nodeSize + newItem.nodeSize - (parentEnd - parentPos);
}

function _mapLiftedSelection(options: MapLiftedSelectionOptions): void {
  const { tr, selection, ...bounds } = options;
  if (selection instanceof AllSelection) {
    tr.setSelection(new AllSelection(tr.doc));
    return;
  }
  tr.setSelection(
    TextSelection.create(
      tr.doc,
      _mapLiftedPosition({ ...bounds, p: selection.anchor }),
      _mapLiftedPosition({ ...bounds, p: selection.head }),
    ),
  );
}

function _buildLiftedNodes($pos: ResolvedPos): {
  newParent: ProseMirrorNode;
  newItem: ProseMirrorNode;
  item: ProseMirrorNode;
  suffixSize: number;
} {
  const parent = $pos.node(-3);
  const listIndex = $pos.index(-3);
  const list = $pos.node(-2);
  const item = $pos.node(-1);
  const itemIndex = $pos.index(-2);
  const prefix = list.children.slice(0, itemIndex);
  const suffix = list.children.slice(itemIndex + 1);
  const newParent = parent.copy(
    Fragment.from([
      ...parent.children.slice(0, listIndex),
      ...(prefix.length ? [list.copy(Fragment.from(prefix))] : []),
    ]),
  );
  const suffixLists = suffix.length ? [list.copy(Fragment.from(suffix))] : [];
  const newItem = item.copy(
    Fragment.from([
      ...item.children,
      ...suffixLists,
      ...parent.children.slice(listIndex + 1),
    ]),
  );
  return {
    newParent,
    newItem,
    item,
    suffixSize: suffixLists[0]?.nodeSize ?? 0,
  };
}

function _replaceTrailingLists(options: {
  tr: Transaction;
  $pos: ResolvedPos;
}): boolean {
  const { tr, $pos } = options;
  const parentPos = $pos.before(-3);
  const parentEnd = $pos.after(-3);
  const { newParent, newItem, item, suffixSize } = _buildLiftedNodes($pos);
  const oldSelection = tr.selection;
  tr.replaceWith(parentPos, parentEnd, Fragment.from([newParent, newItem]));
  _mapLiftedSelection({
    tr,
    selection: oldSelection,
    parentPos,
    parentEnd,
    itemPos: $pos.before(-1),
    itemEnd: $pos.after(-1),
    trailingStart: $pos.after(-2),
    newParent,
    newItem,
    item,
    suffixSize,
  });
  return true;
}

function _liftWithTrailingLists(options: {
  tr: Transaction;
  position: number;
}): boolean {
  const { tr, position } = options;
  const $pos = tr.doc.resolve(position);
  if (
    $pos.depth < 4 ||
    $pos.node(-1).type.name !== "listItem" ||
    !["bulletList", "orderedList"].includes($pos.node(-2).type.name) ||
    $pos.node(-3).type.name !== "listItem"
  ) {
    return false;
  }
  const parent = $pos.node(-3);
  const listIndex = $pos.index(-3);
  if (listIndex >= parent.childCount - 1) {
    return false;
  }
  return _replaceTrailingLists({ tr, $pos });
}

function _liftLine(options: { tr: Transaction; position: number }): boolean {
  const { tr, position } = options;
  const { doc } = tr;
  const state = EditorState.create({
    doc,
    selection: TextSelection.create(doc, position),
  });
  const lifted = liftListItem(doc.type.schema.nodes.listItem!)(
    state,
    (lift) => {
      lift.steps.forEach((step) => {
        return tr.step(step);
      });
    },
  );
  return lifted || _liftWithTrailingLists(options);
}

/** Takes every selected line out of its lists, preserving the selection. */
export function leaveLists(tr: Transaction): boolean {
  let line = _findListedLine(tr);
  while (line !== undefined && _liftLine({ tr, position: line })) {
    line = _findListedLine(tr);
  }
  return line === undefined;
}

/** Lifts selected list lines one level for the list keyboard shortcut. */
export function liftListItemsOneLevel(tr: Transaction): boolean {
  const positions: number[] = [];
  tr.doc.nodesBetween(
    tr.selection.from,
    tr.selection.to,
    (node, position, parent) => {
      if (node.isTextblock && parent?.type.name === "listItem") {
        positions.push(position + 1);
      }
    },
  );
  let lifted = false;
  positions.reverse().forEach((position) => {
    lifted = _liftLine({ tr, position }) || lifted;
  });
  return lifted;
}
