import { prop } from "@avandar/utils";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { PageDirection } from "@/views/DataPageView/layout/LogicalAxis/LogicalAxis";

/** Where an item sits in a canvas area, as the page stores it. */
export type CanvasItemBox = Pick<
  DataPageDocument.CanvasItem,
  "x" | "y" | "width" | "height"
>;

type PhysicalRect = { x: number; y: number; width: number; height: number };
type SurfaceSize = { width: number; height: number };

/** The arrow keys that move a selected canvas item. */
export type CanvasNudgeKey =
  | "ArrowUp"
  | "ArrowDown"
  | "ArrowLeft"
  | "ArrowRight";

/** The smallest an item may get, so its handles stay reachable. */
const MIN_ITEM_WIDTH_PX = 90;
const MIN_ITEM_HEIGHT_PX = 48;

/** Items whose tops are this close read as one line when stacked. */
const STACK_BAND_PX = 32;

const NUDGE_DELTAS: Record<CanvasNudgeKey, { x: number; y: number }> = {
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
};

function _clamp(options: { value: number; min: number; max: number }): number {
  return Math.min(
    Math.max(options.value, options.min),
    Math.max(options.min, options.max),
  );
}

function _makePhysicalRectFromBox(
  options: Readonly<{
    box: CanvasItemBox;
    surfaceWidth: number;
    direction: PageDirection;
  }>,
): PhysicalRect {
  const { box, surfaceWidth, direction } = options;
  const pixelsPerUnit = surfaceWidth / DataPageDocument.WIDTH_UNITS;
  const width = box.width * pixelsPerUnit;
  const startOffset = box.x * pixelsPerUnit;
  return {
    x: direction === "ltr" ? startOffset : surfaceWidth - startOffset - width,
    y: box.y,
    width,
    height: box.height,
  };
}

function _makeBoxFromPhysicalRect(
  options: Readonly<{
    rect: PhysicalRect;
    surface: SurfaceSize;
    direction: PageDirection;

    /** The smallest the box may come out, in pixels. */
    minSize?: SurfaceSize;
  }>,
): CanvasItemBox {
  const { rect, surface, direction } = options;
  const minSize = options.minSize ?? {
    width: MIN_ITEM_WIDTH_PX,
    height: MIN_ITEM_HEIGHT_PX,
  };
  const width = _clamp({
    value: rect.width,
    min: Math.min(minSize.width, surface.width),
    max: surface.width,
  });
  const height = _clamp({
    value: rect.height,
    min: minSize.height,
    max: surface.height,
  });
  const x = _clamp({ value: rect.x, min: 0, max: surface.width - width });
  const y = _clamp({ value: rect.y, min: 0, max: surface.height - height });
  const startOffset = direction === "ltr" ? x : surface.width - x - width;
  const unitsPerPixel = DataPageDocument.WIDTH_UNITS / surface.width;
  const widthUnits = Math.round(width * unitsPerPixel);
  return {
    x: Math.min(
      Math.round(startOffset * unitsPerPixel),
      DataPageDocument.WIDTH_UNITS - widthUnits,
    ),
    y: Math.round(y),
    width: widthUnits,
    height: Math.round(height),
  };
}

/**
 * The smallest an item may come out when it is moved or resized. One that was
 * sized on a wider page can already be under the usual smallest size here, and
 * it stays as it is until it is made larger.
 */
function _getMinSizeFor(rect: PhysicalRect): SurfaceSize {
  return {
    width: Math.min(MIN_ITEM_WIDTH_PX, rect.width),
    height: Math.min(MIN_ITEM_HEIGHT_PX, rect.height),
  };
}

type ChangeBoxOptions = {
  box: CanvasItemBox;

  /** How far to go in screen pixels: `x` to the right and `y` down. */
  delta: { x: number; y: number };
  surface: SurfaceSize;
  direction: PageDirection;
};

function _getMovedBox(options: Readonly<ChangeBoxOptions>): CanvasItemBox {
  const { box, delta, surface, direction } = options;
  const rect = _makePhysicalRectFromBox({
    box,
    surfaceWidth: surface.width,
    direction,
  });
  return _makeBoxFromPhysicalRect({
    rect: { ...rect, x: rect.x + delta.x, y: rect.y + delta.y },
    surface,
    direction,
    minSize: _getMinSizeFor(rect),
  });
}

function _getResizedBox(options: Readonly<ChangeBoxOptions>): CanvasItemBox {
  const { box, delta, surface, direction } = options;
  const rect = _makePhysicalRectFromBox({
    box,
    surfaceWidth: surface.width,
    direction,
  });
  const isLtr = direction === "ltr";
  // Growing stops at the area's end edge and bottom instead of pushing the
  // item back toward its start.
  const roomToGrow = isLtr ? surface.width - rect.x : rect.x + rect.width;
  const minSize = _getMinSizeFor(rect);
  const width = _clamp({
    value: rect.width + (isLtr ? delta.x : -delta.x),
    min: minSize.width,
    max: roomToGrow,
  });
  const height = _clamp({
    value: rect.height + delta.y,
    min: minSize.height,
    max: surface.height - rect.y,
  });
  const x = isLtr ? rect.x : rect.x + rect.width - width;
  return _makeBoxFromPhysicalRect({
    rect: { x, y: rect.y, width, height },
    surface,
    direction,
    minSize,
  });
}

type NudgeOptions = Omit<ChangeBoxOptions, "delta"> & {
  key: CanvasNudgeKey;
  stepPx: number;
};

/** Positions of the items, line by line, and from the start in each line. */
function _getStackOrder(boxes: readonly CanvasItemBox[]): number[] {
  const byTop = boxes
    .map((box, index) => {
      return { box, index };
    })
    .toSorted((first, second) => {
      return first.box.y - second.box.y;
    });
  const lines: Array<typeof byTop> = [];
  byTop.forEach((item) => {
    const line = lines.at(-1);
    if (line && item.box.y - line[0]!.box.y <= STACK_BAND_PX) {
      line.push(item);
      return;
    }
    lines.push([item]);
  });
  return lines.flatMap((line) => {
    return line
      .toSorted((first, second) => {
        return first.box.x - second.box.x;
      })
      .map(prop("index"));
  });
}

/**
 * Converts canvas area items between how the page stores them and where they
 * are on screen, and keeps every item inside its area. Dragging, arrow
 * keys, and the stack on a phone all use it.
 */
export const CanvasGeometry = {
  /** Where an item is drawn, in pixels from the area's left and top. */
  makePhysicalRectFromBox: _makePhysicalRectFromBox,

  /** The stored box for an item left at a screen rectangle in the area. */
  makeBoxFromPhysicalRect: _makeBoxFromPhysicalRect,

  /** The box after an item is dragged, kept inside its area. */
  getMovedBox: _getMovedBox,

  /**
   * The box after dragging the corner at the item's end and bottom, which
   * is on the left in Arabic. The item's start and top stay where they are.
   */
  getResizedBox: _getResizedBox,

  /**
   * The box after one arrow key press. Arrows follow the screen: in Arabic,
   * ArrowRight moves an item toward the edge reading begins at.
   */
  getNudgedBox: (options: Readonly<NudgeOptions>): CanvasItemBox => {
    const { key, stepPx, ...target } = options;
    const { x, y } = NUDGE_DELTAS[key];
    const delta = { x: x * stepPx, y: y * stepPx };
    return _getMovedBox({ ...target, delta });
  },

  /**
   * The order in which a narrow screen stacks items, as positions in `boxes`:
   * top to bottom, then from the start edge among items on about one line.
   */
  getStackOrder: _getStackOrder,
};
