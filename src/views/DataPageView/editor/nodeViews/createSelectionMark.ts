import type { NodeView } from "@tiptap/pm/view";

/**
 * Marks a block that is selected as a whole, for a node view. The editor's own
 * way also makes the block draggable by the browser, which would take over
 * dragging what is inside it, such as a map or the gap between two columns.
 */
export function createSelectionMark(
  dom: HTMLElement,
): Required<Pick<NodeView, "selectNode" | "deselectNode">> {
  return {
    selectNode: () => {
      dom.classList.add("ProseMirror-selectednode");
    },
    deselectNode: () => {
      dom.classList.remove("ProseMirror-selectednode");
    },
  };
}
