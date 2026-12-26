import { AllSelection } from "@tiptap/pm/state";
import { canJoin } from "@tiptap/pm/transform";
import { leaveLists } from "@/views/DataPageView/editor/leaveLists/leaveLists";
import type { Command } from "@tiptap/core";
import type {
  Node as ProseMirrorNode,
  NodeRange,
  ResolvedPos,
} from "@tiptap/pm/model";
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

type JoinCheckOptions = Readonly<{
  left: ProseMirrorNode;
  right: ProseMirrorNode;
  name: ListName;
}>;

function _canJoinLists(options: JoinCheckOptions): boolean {
  const { left, right, name } = options;
  if (
    left.type.name !== name ||
    right.type.name !== name ||
    (left.attrs.align ?? null) !== (right.attrs.align ?? null) ||
    (right.attrs.spaceAbove ?? null) !== null
  ) {
    return false;
  }
  return (
    name !== "orderedList" ||
    right.attrs.start == null ||
    (left.attrs.start ?? 1) + left.childCount === right.attrs.start
  );
}

/** Joins two lists of one kind that meet at `position`. */
function _joinLists(options: {
  tr: Transaction;
  position: number;
  name: ListName;
}): void {
  const { tr, position, name } = options;
  const { nodeBefore, nodeAfter } = tr.doc.resolve(position);
  if (
    nodeBefore &&
    nodeAfter &&
    _canJoinLists({ left: nodeBefore, right: nodeAfter, name }) &&
    canJoin(tr.doc, position)
  ) {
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

type PlacedList = Readonly<{ node: ProseMirrorNode; pos: number }>;

type ChildListOptions = Readonly<{
  parent: ProseMirrorNode;
  parentStart: number;
  startIndex: number;
  endIndex: number;
}>;

function _collectChildLists(options: ChildListOptions): PlacedList[] {
  const { parent, parentStart, startIndex, endIndex } = options;
  const lists: PlacedList[] = [];
  parent.forEach((node, offset, index) => {
    if (
      index >= startIndex &&
      index < endIndex &&
      ["bulletList", "orderedList"].includes(node.type.name)
    ) {
      lists.push({ node, pos: parentStart + offset });
    }
  });
  return lists;
}

function _isFirstItemLineSelected(
  options: Readonly<{ range: NodeRange; $from: ResolvedPos }>,
): boolean {
  const { range, $from } = options;
  let end: number | undefined;
  range.parent.forEach((node, offset, index) => {
    if (index === range.startIndex && node.firstChild) {
      end = $from.start(range.depth) + offset + 1 + node.firstChild.nodeSize;
    }
  });
  return end !== undefined && $from.pos < end;
}

function _findContainingLists(
  options: Readonly<{ tr: Transaction; name: ListName }>,
): PlacedList[] {
  const { tr, name } = options;
  const names = ["bulletList", "orderedList"];
  if (tr.selection instanceof AllSelection) {
    const node = tr.doc.firstChild;
    return tr.doc.childCount === 1 && node && names.includes(node.type.name)
      ? [{ node, pos: 0 }]
      : [];
  }
  const { $from, $to } = tr.selection;
  const range = $from.blockRange($to);
  if (!range) {
    return [];
  }
  if (names.includes(range.parent.type.name)) {
    return _isFirstItemLineSelected({ range, $from })
      ? [{ node: range.parent, pos: $from.before(range.depth) }]
      : [];
  }
  if (
    range.parent.type.name === "listItem" &&
    range.depth >= 2 &&
    names.includes($from.node(range.depth - 1).type.name)
  ) {
    const outer = {
      node: $from.node(range.depth - 1),
      pos: $from.before(range.depth - 1),
    };
    if (
      range.startIndex > 0 ||
      (outer.node.type.name === name && range.endIndex > 1)
    ) {
      return _collectChildLists({
        parent: range.parent,
        parentStart: $from.start(range.depth),
        startIndex: Math.max(1, range.startIndex),
        endIndex: range.endIndex,
      });
    }
    return [outer];
  }
  return [];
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
    const otherLists = _findContainingLists({ tr, name }).filter(({ node }) => {
      return node.type.name !== name;
    });
    if (otherLists.length > 0) {
      otherLists.reverse().forEach(({ node, pos }) => {
        const { id, align, spaceAbove } = node.attrs;
        tr.setNodeMarkup(pos, tr.doc.type.schema.nodes[name]!, {
          id,
          align,
          spaceAbove,
          ...(name === "orderedList" ? { start: null } : {}),
        });
        _joinLists({ tr, position: pos + node.nodeSize, name });
        _joinLists({ tr, position: pos, name });
      });
      return true;
    }
    if (!leaveLists(tr)) {
      return false;
    }
    _wrapLines({ tr, name });
    return true;
  };
}
