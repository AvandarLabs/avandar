import type { EditorState, Transaction } from "@tiptap/pm/state";

export function joinAdjacentListItem(options: Readonly<{
  state: EditorState;
  dispatch: (tr: Transaction) => void;
  side: "before" | "after";
}>): boolean {
  const { state, dispatch, side } = options;
  const { selection } = state;
  const { $from } = selection;
  if (!selection.empty || $from.depth < 2 || $from.parent.type.name !== "paragraph" ||
      $from.node(-1).type.name !== "listItem" || $from.index(-1) !== 0) return false;
  const list = $from.node(-2);
  const index = $from.index(-2);
  let boundary: number;
  if (side === "before") {
    if ($from.parentOffset !== 0 || index === 0) return false;
    const previous = list.child(index - 1);
    if (previous.type.name !== "listItem" || previous.childCount !== 1 || previous.firstChild?.type.name !== "paragraph") return false;
    boundary = $from.before(-1);
  } else {
    if ($from.parentOffset !== $from.parent.content.size || $from.node(-1).childCount !== 1 || index >= list.childCount - 1) return false;
    const next = list.child(index + 1);
    if (next.type.name !== "listItem" || next.firstChild?.type.name !== "paragraph") return false;
    boundary = $from.after(-1);
  }
  dispatch(state.tr.join(boundary, 2).scrollIntoView());
  return true;
}
