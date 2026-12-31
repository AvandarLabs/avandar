import { PageMeasure } from "@/views/DataPageView/editor/interactions/PageMeasure";
import { CanvasItems } from "@/views/DataPageView/layout/CanvasItems/CanvasItems";
import type { EditorView } from "@tiptap/pm/view";

/**
 * Measures the surface around an item for `startCanvasItemDrag` and
 * `createCanvasKeys`. Returns dimensions in pixels, or undefined if the
 * item has no position on a surface, as in a narrow page's stack.
 */
export function measureCanvasSurface({
  view,
  position,
}: Readonly<{ view: EditorView; position: number }>):
  | { width: number; height: number }
  | undefined {
  const place = CanvasItems.getPlace({ doc: view.state.doc, position });
  const item = PageMeasure.getNodeElement({ view, position });
  if (!place || !item || getComputedStyle(item).position !== "absolute") {
    return undefined;
  }
  const area = PageMeasure.getNodeElement({
    view,
    position: place.areaPosition,
  });
  return area
    ? { width: area.clientWidth, height: place.area.attrs.height }
    : undefined;
}
