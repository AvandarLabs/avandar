import { ReactNodeViewRenderer } from "@tiptap/react";
import { BoxNodeView } from "@/views/DataPageView/editor/nodeViews/BoxNodeView/BoxNodeView";
import { ColumnNodeView } from "@/views/DataPageView/editor/nodeViews/ColumnNodeView/ColumnNodeView";
import { createGadgetNodeView } from "@/views/DataPageView/editor/nodeViews/createGadgetNodeView/createGadgetNodeView";
import { createRowNodeView } from "@/views/DataPageView/editor/nodeViews/createRowNodeView";
import { LockedBlockNodeView } from "@/views/DataPageView/editor/nodeViews/LockedBlockNodeView/LockedBlockNodeView";
import { PictureBlockView } from "@/views/DataPageView/editor/nodeViews/PictureBlockView/PictureBlockView";
import type { DataPageNodeViewContext } from "@/views/DataPageView/editor/nodeViews/DataPageNodeViewContext.types";
import type { NodeViewRenderer } from "@tiptap/core";

/**
 * How the editor draws the blocks that are more than text, for
 * `createDataPageNodes`. Text keeps Tiptap's own drawing.
 */
export function createDataPageNodeViews(
  context: Readonly<DataPageNodeViewContext>,
): Record<string, NodeViewRenderer> {
  return {
    row: createRowNodeView(),
    column: ColumnNodeView.create(context),
    container: BoxNodeView.create(),
    cellContainer: BoxNodeView.create(),
    gadget: createGadgetNodeView(context),
    image: ReactNodeViewRenderer(PictureBlockView, {
      attrs: ({ node }) => {
        return { "data-tile-id": node.attrs.id ?? "" };
      },
      stopEvent: ({ event }) => {
        return !(event instanceof DragEvent);
      },
    }),
    lockedBlock: ReactNodeViewRenderer(LockedBlockNodeView),
  };
}
