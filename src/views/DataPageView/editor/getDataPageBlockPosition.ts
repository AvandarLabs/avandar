import { NodeSelection } from "@tiptap/pm/state";
import type { Selection } from "@tiptap/pm/state";

/**
 * Where the block holding the selection starts: a paragraph, a whole list, or
 * a gadget, in a column or box when it is in one. Handles, shortcuts, and the
 * add menu act on it. Undefined when no single block holds the selection.
 */
export function getDataPageBlockPosition(
  selection: Selection,
): number | undefined {
  if (selection instanceof NodeSelection && selection.node.isBlock) {
    return selection.from;
  }
  const { $from } = selection;
  if ($from.nodeAfter?.type.isInGroup("pageBlock") && $from.nodeAfter.isAtom) {
    return $from.pos;
  }
  const depth = Array.from({ length: $from.depth }, (_, index) => {
    return $from.depth - index;
  }).find((candidate) => {
    // A line or a list inside a list belongs to the outermost list.
    return (
      $from.node(candidate).type.isInGroup("pageBlock") &&
      $from.node(candidate - 1).type.name !== "listItem"
    );
  });
  return depth === undefined ? undefined : $from.before(depth);
}
