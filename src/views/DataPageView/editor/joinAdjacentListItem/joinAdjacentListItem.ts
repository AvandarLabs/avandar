import type { ResolvedPos } from "@tiptap/pm/model";
import type { EditorState, Transaction } from "@tiptap/pm/state";

function _findJoinBoundary(options: {
  $from: ResolvedPos;
  side: "before" | "after";
}): number | undefined {
  const { $from, side } = options;
  const list = $from.node(-2);
  const index = $from.index(-2);
  if (side === "before") {
    if ($from.parentOffset !== 0 || index === 0) {
      return undefined;
    }
    const previous = list.child(index - 1);
    if (
      previous.type.name !== "listItem" ||
      previous.childCount !== 1 ||
      previous.firstChild?.type.name !== "paragraph"
    ) {
      return undefined;
    }
    return $from.before(-1);
  }
  if (
    $from.parentOffset !== $from.parent.content.size ||
    $from.node(-1).childCount !== 1 ||
    index >= list.childCount - 1
  ) {
    return undefined;
  }
  const nextItem = list.child(index + 1);
  if (
    nextItem.type.name !== "listItem" ||
    nextItem.firstChild?.type.name !== "paragraph"
  ) {
    return undefined;
  }
  return $from.after(-1);
}

/** Joins the current list item with its adjacent sibling item. */
export function joinAdjacentListItem(
  options: Readonly<{
    state: EditorState;
    dispatch: (tr: Transaction) => void;
    side: "before" | "after";
  }>,
): boolean {
  const { state, dispatch, side } = options;
  const { selection } = state;
  const { $from } = selection;
  if (
    !selection.empty ||
    $from.depth < 2 ||
    $from.parent.type.name !== "paragraph" ||
    $from.node(-1).type.name !== "listItem" ||
    $from.index(-1) !== 0
  ) {
    return false;
  }
  const boundary = _findJoinBoundary({ $from, side });
  if (boundary === undefined) {
    return false;
  }
  dispatch(state.tr.join(boundary, 2).scrollIntoView());
  return true;
}
