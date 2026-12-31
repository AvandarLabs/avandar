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

      /**
       * For a change of place, size or order that a canvas area only shows
       * while its items have places. While they are stacked the action is not
       * offered and does nothing.
       */
      needsPlaces?: true;
    }
  >,
): BlockAction {
  const { isShown, needsPlaces, apply, ...rest } = action;
  const isUnseen = (context: Parameters<BlockAction["getState"]>[0]) => {
    return needsPlaces === true && context.isStacked === true;
  };
  return {
    ...rest,
    apply: (tr, context) => {
      return !isUnseen(context) && apply(tr, context);
    },
    getState: (context) => {
      if (isUnseen(context) || (isShown && !isShown(context))) {
        return undefined;
      }
      return apply(context.state.tr, context) ? "enabled" : "disabled";
    },
  };
}
