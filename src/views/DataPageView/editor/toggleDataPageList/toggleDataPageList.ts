import { canJoin } from "@tiptap/pm/transform";
import { leaveLists } from "@/views/DataPageView/editor/leaveLists/leaveLists";
import type { Command } from "@tiptap/core";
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
    if (range) {
      tr.wrap(range, [{ type: nodes[name]! }, { type: nodes.listItem! }]);
      const end = position + tr.doc.nodeAt(position)!.nodeSize;
      _joinLists({ tr, position: end, name });
      _joinLists({ tr, position, name });
    }
  });
}

/**
 * Turns the selected lines into a list, changes the kind of the list they are
 * in, or takes them out of it. The shared command puts all the lines in one
 * item on the way, which a page cannot hold.
 */
export function toggleDataPageList(name: ListName): Command {
  return ({ tr, commands }) => {
    const lists = _getSelectedLists(tr);
    if (lists.size === 1 && lists.has(name)) {
      leaveLists(tr);
      return true;
    }
    const { $from, $to } = tr.selection;
    const range = $from.blockRange($to);
    const isInOneList =
      lists.size === 1 &&
      !lists.has(undefined) &&
      range !== null &&
      range.depth > 0 &&
      ["listItem", "bulletList", "orderedList"].includes(
        range.parent.type.name,
      );
    if (isInOneList) {
      return commands.toggleList(name, "listItem");
    }
    leaveLists(tr);
    _wrapLines({ tr, name });
    return true;
  };
}
