import { Extension } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { getDataPageBlockPosition } from "@/views/DataPageView/editor/getDataPageBlockPosition";
import { selectDataPageBlock } from "@/views/DataPageView/editor/selectDataPageBlock";

/** After every open menu, so that Escape closes one before anything else. */
const PRIORITY = 10;

/** Where the row or box around a selected block starts. */
function _getOuterPosition({ $from }: NodeSelection): number | undefined {
  const depth =
    $from.parent.type.name === "column" ? $from.depth - 1 : $from.depth;
  return depth > 0 ? $from.before(depth) : undefined;
}

/**
 * Selects whole blocks from the keyboard. Escape selects the block around the
 * caret, and then the row or box around that. Tab goes from a selected gadget
 * into it.
 */
export function createBlockSelectionKeys(
  options: Readonly<{
    /** Moves focus into a gadget. False when nothing in it takes focus. */
    onEnterGadget: (blockId: string) => boolean;
  }>,
): Extension {
  return Extension.create({
    name: "blockSelectionKeys",
    priority: PRIORITY,
    addKeyboardShortcuts() {
      const { editor } = this;
      return {
        Escape: () => {
          const { selection } = editor.state;
          const position =
            selection instanceof NodeSelection
              ? _getOuterPosition(selection)
              : getDataPageBlockPosition(selection);
          if (position === undefined) {
            return false;
          }
          selectDataPageBlock(editor.view, position);
          return true;
        },
        Tab: () => {
          const { selection } = editor.state;
          return (
            selection instanceof NodeSelection &&
            selection.node.type.name === "gadget" &&
            options.onEnterGadget(selection.node.attrs.id)
          );
        },
      };
    },
  });
}
