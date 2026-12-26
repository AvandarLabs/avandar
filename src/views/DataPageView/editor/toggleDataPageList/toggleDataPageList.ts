import { AllSelection } from "@tiptap/pm/state";
import { canJoin } from "@tiptap/pm/transform";
import { leaveLists } from "@/views/DataPageView/editor/leaveLists/leaveLists";
import type { Command } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";

type ListName = "bulletList" | "orderedList";

/** The lists the selected lines are in. `undefined` stands for no list. */
function _getSelectedLists(tr: Transaction): Set<string | undefined> {
  const { from, to } = tr.selection;
  const names = new Set<string | undefined>();
  tr.doc.nodesBetween(from, to, (node, position, parent) => {
    if (node.isTextblock) {
      names.add(
        parent?.type.name === "listItem"
          ? tr.doc.resolve(position).node(-1).type.name
          : undefined,
      );
    }
  });
  return names;
}

/** Joins two lists of one kind that meet at `position`. */
function _joinLists(options: {
  tr: Transaction;
  position: number;
  name: ListName;
}): void {
  const { tr, position, name } = options;
  const { nodeBefore, nodeAfter } = tr.doc.resolve(position);
  const areSame =
    nodeBefore?.type.name === name && nodeAfter?.type.name === name;
  if (areSame && canJoin(tr.doc, position)) {
    tr.join(position);
  }
}

/** Makes a list item of every selected line. */
function _wrapLines(options: { tr: Transaction; name: ListName }): void {
  const { tr, name } = options;
  const { nodes } = tr.doc.type.schema;
  const { from, to } = tr.selection;
  tr.setBlockType(from, to, nodes.paragraph!, ({ attrs }) => {
    return attrs;
  });
  const positions: number[] = [];
  tr.doc.nodesBetween(from, to, (node, position) => {
    if (node.type.name === "paragraph") {
      positions.push(position);
    }
  });
  // From the last to the first, so that the earlier positions stay right.
  positions.reverse().forEach((position) => {
    const range = tr.doc.resolve(position + 1).blockRange();
    if (
      range &&
      range.parent.canReplaceWith(
        range.startIndex,
        range.endIndex,
        nodes[name]!,
      )
    ) {
      tr.wrap(range, [{ type: nodes[name]! }, { type: nodes.listItem! }]);
      const end = position + tr.doc.nodeAt(position)!.nodeSize;
      _joinLists({ tr, position: end, name });
      _joinLists({ tr, position, name });
    }
  });
}

function _findContainingList(
  tr: Transaction,
): { node: ProseMirrorNode; pos: number } | undefined {
  const names = ["bulletList", "orderedList"];
  if (tr.selection instanceof AllSelection) {
    const node = tr.doc.firstChild;
    return tr.doc.childCount === 1 && node && names.includes(node.type.name)
      ? { node, pos: 0 }
      : undefined;
  }
  const { $from, $to } = tr.selection;
  const range = $from.blockRange($to);
  if (!range) {
    return undefined;
  }
  if (names.includes(range.parent.type.name)) {
    return { node: range.parent, pos: $from.before(range.depth) };
  }
  if (
    range.parent.type.name === "listItem" &&
    range.depth >= 2 &&
    names.includes($from.node(range.depth - 1).type.name)
  ) {
    return {
      node: $from.node(range.depth - 1),
      pos: $from.before(range.depth - 1),
    };
  }
  return undefined;
}

/**
 * Turns the selected lines into a list, changes the kind of the list they are
 * in, or takes them out of it. The shared command puts all the lines in one
 * item on the way, which a page cannot hold.
 */
export function toggleDataPageList(name: ListName): Command {
  return ({ tr }) => {
    const lists = _getSelectedLists(tr);
    if (lists.size === 1 && lists.has(name)) {
      return leaveLists(tr);
    }
    const containing = _findContainingList(tr);
    if (containing && containing.node.type.name !== name) {
      const { node, pos } = containing;
      const { id, align, spaceAbove } = node.attrs;
      tr.setNodeMarkup(pos, tr.doc.type.schema.nodes[name]!, {
        id,
        align,
        spaceAbove,
        ...(name === "orderedList" ? { start: null } : {}),
      });
      _joinLists({ tr, position: pos + node.nodeSize, name });
      _joinLists({ tr, position: pos, name });
      return true;
    }
    if (!leaveLists(tr)) {
      return false;
    }
    _wrapLines({ tr, name });
    return true;
  };
}
