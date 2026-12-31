import { GadgetViews } from "@/views/DataPageView/gadgets/GadgetViews/GadgetViews";
import { CanvasItems } from "@/views/DataPageView/layout/CanvasItems/CanvasItems";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";

type BlockHeights = { height: number; minHeight: number };

const MIN_AREA_HEIGHT_PX = 120;

/** Sizes for a kind of gadget this version cannot draw. */
const UNKNOWN_GADGET_HEIGHTS = { defaultHeight: 160, minHeight: 80 };

/** An area is never shorter than what lies on it. */
function _getAreaHeights(area: ProseMirrorNode): BlockHeights {
  const bottoms = area.children.map(({ attrs }) => {
    return attrs.y + attrs.height;
  });
  return {
    height: area.attrs.height,
    minHeight: Math.max(MIN_AREA_HEIGHT_PX, ...bottoms),
  };
}

/**
 * The height a block has on the page and the least it may have, in pixels. A
 * gadget nobody has resized has the usual height of its kind. Undefined for a
 * block that is as tall as its text.
 */
export function getBlockHeights(
  node: ProseMirrorNode,
): BlockHeights | undefined {
  if (CanvasItems.isItem(node)) {
    return { height: node.attrs.height, minHeight: 0 };
  }
  if (node.type.name === "canvasArea") {
    return _getAreaHeights(node);
  }
  if (node.type.name !== "gadget") {
    return undefined;
  }
  const { defaultHeight, minHeight } =
    GadgetViews.get(node.attrs.kind) ?? UNKNOWN_GADGET_HEIGHTS;
  return { height: node.attrs.height ?? defaultHeight, minHeight };
}
