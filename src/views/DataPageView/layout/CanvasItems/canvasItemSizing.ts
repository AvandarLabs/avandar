import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { GadgetViews } from "@/views/DataPageView/gadgets/GadgetViews/GadgetViews";
import type { CanvasItemBox } from "@/views/DataPageView/layout/CanvasGeometry/CanvasGeometry";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";

const { WIDTH_UNITS } = DataPageDocument;
const NEW_ITEM = { width: 480, height: 120 };
type ItemSize = Pick<CanvasItemBox, "width" | "height">;

/** A box pulled back into its area. One that is too large is cut to fit. */
export function fitCanvasItemInArea(options: {
  area: ProseMirrorNode;
  box: CanvasItemBox;
}): CanvasItemBox {
  const { area, box } = options;
  const width = Math.min(box.width, WIDTH_UNITS);
  const height = Math.min(box.height, area.attrs.height);
  return {
    x: Math.max(0, Math.min(box.x, WIDTH_UNITS - width)),
    y: Math.max(0, Math.min(box.y, area.attrs.height - height)),
    width,
    height,
  };
}

/** Chooses an initial canvas size for a new block. */
export function getNewCanvasItemSize(node: ProseMirrorNode): ItemSize {
  const usualHeight =
    node.type.name === "image"
      ? 320
      : GadgetViews.get(node.attrs.kind)?.defaultHeight;
  return {
    width: NEW_ITEM.width,
    height: node.attrs.height ?? usualHeight ?? NEW_ITEM.height,
  };
}
