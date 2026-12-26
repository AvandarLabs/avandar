import { ReactNodeViewRenderer } from "@tiptap/react";
import { createGadgetNodeView } from "@/views/DataPageView/editor/nodeViews/createGadgetNodeView";
import { LockedBlockView } from "@/views/DataPageView/editor/nodeViews/LockedBlockView";
import type { DataPageNodeViewContext } from "@/views/DataPageView/editor/nodeViews/DataPageNodeViewContext";
import type { NodeViewRenderer } from "@tiptap/core";

/**
 * How the editor draws the blocks that are more than text, for
 * `createDataPageNodes`. Text keeps Tiptap's own drawing.
 */
export function createDataPageNodeViews(
  context: Readonly<DataPageNodeViewContext>,
): Record<string, NodeViewRenderer> {
  return {
    gadget: createGadgetNodeView(context),
    lockedBlock: ReactNodeViewRenderer(LockedBlockView),
  };
}
