import { startHeightDrag } from "@/views/DataPageView/editor/interactions/startHeightDrag";
import { createDragHandle } from "@/views/DataPageView/editor/nodeViews/createDragHandle";
import css from "@/views/DataPageView/editor/nodeViews/createHeightHandle/createHeightHandle.module.css";
import type { DataPageNodeViewContext } from "@/views/DataPageView/editor/nodeViews/DataPageNodeViewContext.types";
import type { NodeViewRendererProps } from "@tiptap/core";

/** Creates the handle at the bottom of a block that changes its height. */
export function createHeightHandle(
  options: Pick<NodeViewRendererProps, "view" | "getPos"> &
    Pick<DataPageNodeViewContext, "interactions">,
): HTMLElement {
  const { view, getPos, interactions } = options;
  const handle = createDragHandle({
    className: css.heightHandle,
    onPress: (event) => {
      const position = getPos();
      if (view.editable && position !== undefined) {
        interactions.closeMenu();
        startHeightDrag({ view, position, event });
      }
    },
  });
  handle.dataset.heightHandle = "";
  handle.hidden = !view.editable;
  return handle;
}
