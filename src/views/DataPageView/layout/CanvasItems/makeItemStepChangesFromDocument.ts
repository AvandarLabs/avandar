import { CanvasItems } from "@/views/DataPageView/layout/CanvasItems/CanvasItems";
import type { SizeStep } from "@/views/DataPageView/layout/BlockSizes/BlockSizes";
import type { CanvasItemBox } from "@/views/DataPageView/layout/CanvasGeometry/CanvasGeometry";
import type { LayoutChange } from "@/views/DataPageView/layout/LayoutChange.types";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";

/** One step wider: a twelfth of half the area. */
const WIDTH_STEP = 50;
const HEIGHT_STEP_PX = 40;

/** The smallest a step leaves an item, in width units and pixels. */
const MIN_ITEM = { width: 100, height: 48 };

/** A smaller size, which is never more than the size there was. */
function _shrink(options: { from: number; by: number; min: number }): number {
  const { from, by, min } = options;
  return Math.min(from, Math.max(min, from - by));
}

/** An item's size after one step, which may be too large for its area. */
const STEPS: Readonly<
  Partial<Record<SizeStep, (box: CanvasItemBox) => Partial<CanvasItemBox>>>
> = {
  wider: ({ width }) => {
    return { width: width + WIDTH_STEP };
  },
  narrower: ({ width }) => {
    return {
      width: _shrink({ from: width, by: WIDTH_STEP, min: MIN_ITEM.width }),
    };
  },
  taller: ({ height }) => {
    return { height: height + HEIGHT_STEP_PX };
  },
  shorter: ({ height }) => {
    return {
      height: _shrink({
        from: height,
        by: HEIGHT_STEP_PX,
        min: MIN_ITEM.height,
      }),
    };
  },
};

/**
 * One step of a canvas item's size, as the block menu offers it. An item at
 * the edge of its area moves back while it grows, so that it always can.
 */
export function makeItemStepChangesFromDocument(
  options: Readonly<{ doc: ProseMirrorNode; position: number; step: SizeStep }>,
): LayoutChange[] {
  const { doc, position, step } = options;
  const place = CanvasItems.getPlace({ doc, position });
  const getSize = STEPS[step];
  if (!place || !getSize) {
    return [];
  }
  const { item, area } = place;
  const box = CanvasItems.getBox(item);
  const attributes = CanvasItems.fitInArea({
    area,
    box: { ...box, ...getSize(box) },
  });
  const hasChanged =
    attributes.width !== box.width || attributes.height !== box.height;
  return hasChanged ? [{ position, attributes }] : [];
}
