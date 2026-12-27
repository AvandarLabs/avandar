import { ReactNodeViewRenderer } from "@tiptap/react";
import { createBoxNodeView } from "@/views/DataPageView/editor/nodeViews/createBoxNodeView/createBoxNodeView";
import { createColumnNodeView } from "@/views/DataPageView/editor/nodeViews/createColumnNodeView/createColumnNodeView";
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
    column: createColumnNodeView(context),
    container: createBoxNodeView(),
    cellContainer: createBoxNodeView(),
    gadget: createGadgetNodeView(context),
    lockedBlock: ReactNodeViewRenderer(LockedBlockNodeView),
  };
}
