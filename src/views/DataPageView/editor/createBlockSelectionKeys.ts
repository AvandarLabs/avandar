import { Extension } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { getDataPageBlockPosition } from "@/views/DataPageView/editor/getDataPageBlockPosition";
import { selectDataPageBlock } from "@/views/DataPageView/editor/selectDataPageBlock";

/** After every open menu, so that Escape closes one before anything else. */
const PRIORITY = 10;

/**
 * Selects whole blocks from the keyboard. Escape selects the block around the
 * caret. Tab goes from a selected gadget into it.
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
          const position = getDataPageBlockPosition(selection);
          if (position === undefined || selection instanceof NodeSelection) {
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
