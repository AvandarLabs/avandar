import { ReactNodeViewRenderer } from "@tiptap/react";
import { createGadgetNodeView } from "@/views/DataPageView/editor/nodeViews/createGadgetNodeView/createGadgetNodeView";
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
    gadget: createGadgetNodeView(context),
    lockedBlock: ReactNodeViewRenderer(LockedBlockNodeView),
  };
}
