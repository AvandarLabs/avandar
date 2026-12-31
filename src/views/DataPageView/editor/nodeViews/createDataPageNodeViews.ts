import { ReactNodeViewRenderer } from "@tiptap/react";
import { BoxNodeView } from "@/views/DataPageView/editor/nodeViews/BoxNodeView/BoxNodeView";
import { ColumnNodeView } from "@/views/DataPageView/editor/nodeViews/ColumnNodeView/ColumnNodeView";
import { createCanvasAreaNodeView } from "@/views/DataPageView/editor/nodeViews/createCanvasAreaNodeView/createCanvasAreaNodeView";
import { createCanvasItemNodeView } from "@/views/DataPageView/editor/nodeViews/createCanvasItemNodeView/createCanvasItemNodeView";
import { createGadgetNodeView } from "@/views/DataPageView/editor/nodeViews/createGadgetNodeView/createGadgetNodeView";
import { createRowNodeView } from "@/views/DataPageView/editor/nodeViews/createRowNodeView";
import { LockedBlockNodeView } from "@/views/DataPageView/editor/nodeViews/LockedBlockNodeView/LockedBlockNodeView";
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
    canvasArea: createCanvasAreaNodeView(context),
    canvasItem: createCanvasItemNodeView(),
    gadget: createGadgetNodeView(context),
    lockedBlock: ReactNodeViewRenderer(LockedBlockNodeView),
  };
}
