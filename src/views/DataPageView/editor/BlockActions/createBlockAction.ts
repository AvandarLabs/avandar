import type { BlockAction } from "@/views/DataPageView/editor/BlockActions/BlockAction.types";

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
