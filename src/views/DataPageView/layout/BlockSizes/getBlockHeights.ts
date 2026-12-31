import { GadgetViews } from "@/views/DataPageView/gadgets/GadgetViews/GadgetViews";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";

/** Sizes for a kind of gadget this version cannot draw. */
const UNKNOWN_GADGET_HEIGHTS = { defaultHeight: 160, minHeight: 80 };

/**
 * The height a block has on the page and the least it may have, in pixels. A
 * gadget nobody has resized has the usual height of its kind. Undefined for a
 * block that is as tall as its text.
 */
export function getBlockHeights(
  node: ProseMirrorNode,
): { height: number; minHeight: number } | undefined {
  if (node.type.name !== "gadget") {
    return undefined;
  }
  const { defaultHeight, minHeight } =
    GadgetViews.get(node.attrs.kind) ?? UNKNOWN_GADGET_HEIGHTS;
  return { height: node.attrs.height ?? defaultHeight, minHeight };
}
