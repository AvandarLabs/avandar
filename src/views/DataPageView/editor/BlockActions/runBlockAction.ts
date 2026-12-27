import { closeHistory } from "@tiptap/pm/history";
import { getDataPageBlockPosition } from "@/views/DataPageView/editor/getDataPageBlockPosition";
import { joinUndoBurst } from "@/views/DataPageView/editor/joinUndoBurst/joinUndoBurst";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine/AddLine";
import type {
  BlockAction,
  BlockActionContext,
} from "@/views/DataPageView/editor/BlockActions/BlockAction.types";
import type { PageInteractions } from "@/views/DataPageView/editor/interactions/createPageInteractions";
import type { EditorState } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";

/** The block that actions apply to: the one selected, or around the caret. */
export function getBlockActionContext(
  state: EditorState,
): BlockActionContext | undefined {
  const position = getDataPageBlockPosition(state.selection);
  const node = position === undefined ? null : state.doc.nodeAt(position);
  return position === undefined || !node
    ? undefined
    : { state, position, node };
}

/**
 * Does something to the selected block, as one undo step, and has screen
 * readers say what changed. False when there was nothing to change. The block
 * menu and the shortcuts both use it. A line that the plus beside a block has
 * open goes away first, because it is not in the undo history.
 */
export function runBlockAction(
  options: Readonly<{
    view: EditorView;
    interactions: PageInteractions;
    action: BlockAction;
  }>,
): boolean {
  const { view, interactions, action } = options;
  const asked = getBlockActionContext(view.state);
  AddLine.close({ view });
  const context = getBlockActionContext(view.state);
  const { tr } = view.state;
  if (
    !context ||
    context.node.attrs.id !== asked?.node.attrs.id ||
    !action.apply(tr, context)
  ) {
    return false;
  }
  const name = `${action.id}-${context.node.attrs.id}`;
  view.dispatch(
    (action.isOneUndo
      ? joinUndoBurst({ view, tr, name })
      : closeHistory(tr)
    ).scrollIntoView(),
  );
  const after = getBlockActionContext(view.state);
  if (action.announce && after) {
    interactions.announce(action.announce(after));
  }
  return true;
}
