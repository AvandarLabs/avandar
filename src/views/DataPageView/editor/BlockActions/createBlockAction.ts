import { setBlockAttributes } from "@/views/DataPageView/layout/setBlockAttributes/setBlockAttributes";
import type { BlockAction } from "@/views/DataPageView/editor/BlockActions/BlockAction.types";
import type { LayoutChange } from "@/views/DataPageView/layout/LayoutChange.types";
import type { Transaction } from "@tiptap/pm/state";

/**
 * Greys an action out while it would change nothing. It tries the action on
 * the side, so the menu never offers something that does nothing.
 */
export function createBlockAction(
  action: Readonly<
    Omit<BlockAction, "getState"> & {
      /** Whether the action makes sense for a block. Always, without it. */
      isShown?: (context: Parameters<BlockAction["getState"]>[0]) => boolean;
    }
  >,
): BlockAction {
  const { isShown, ...rest } = action;
  return {
    ...rest,
    getState: (context) => {
      if (isShown && !isShown(context)) {
        return undefined;
      }
      return action.apply(context.state.tr, context) ? "enabled" : "disabled";
    },
  };
}

/** Saves new sizes to a transaction. False when there are none. */
export function applyLayoutChanges(
  tr: Transaction,
  changes: readonly LayoutChange[],
): boolean {
  changes.forEach((change) => {
    setBlockAttributes(tr, change);
  });
  return changes.length > 0;
}
