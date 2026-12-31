import { constant, matchLiteral } from "@avandar/utils";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { CanvasGeometry } from "@/views/DataPageView/layout/CanvasGeometry/CanvasGeometry";
import { LogicalAxis } from "@/views/DataPageView/layout/LogicalAxis/LogicalAxis";
import type { PageDirection } from "@/views/DataPageView/layout/LogicalAxis/LogicalAxis";
import type {
  BlockDropTarget,
  BlockSide,
  BoxRect,
  LineBox,
  StackBox,
} from "@/views/DataPageView/layout/PageGeometry.types";

/**
 * A landing place and what to draw there while dragging: a line, or on a
 * canvas area the place itself.
 */
export type BlockDrop = { target: BlockDropTarget; indicator: BoxRect };

type FindDropTargetOptions = {
  page: StackBox;
  pointer: { x: number; y: number };
  direction: PageDirection;

  /** The dragged block's size on a canvas area, in width units and pixels. */
  itemSize: { width: number; height: number };

  /** What moving the dragged block there would do. */
  checkMove: (target: BlockDropTarget) => "ok" | "same" | "impossible";
};

type StackOptions = Omit<FindDropTargetOptions, "page"> & { stack: StackBox };
type LineOptions = StackOptions & { line: LineBox; index: number };

/** `"stay"`: letting go here changes nothing. Undefined: look further out. */
type Found = BlockDrop | "stay" | undefined;

const LINE_WIDTH_PX = 3;

/** How far from a block its line is when nothing is on that side. */
const LINE_GAP_PX = 10;

/** Space outside a block's side edges that still counts as its side. */
const OUTER_SIDE_REACH_PX = 48;
const MAX_SIDE_ZONE_PX = 120;
const SIDE_ZONE_SHARE = 0.28;

/** How far from its top and start the pointer holds a block over a canvas. */
const HOLD_PX = 16;

/** The band inside a row or box that still means above or below it. */
const EDGE_PX = 10;

function _bottom(rect: BoxRect): number {
  return rect.top + rect.height;
}

function _toFound(
  options: StackOptions & { target: BlockDropTarget; indicator: BoxRect },
): Found {
  const { target, indicator, checkMove } = options;
  const result = checkMove(target);
  return matchLiteral(result, {
    ok: { target, indicator },
    same: "stay" as const,
    impossible: constant(undefined),
  });
}

/** A drop above the line at `index` of a stack, or below the last one. */
function _findBetween(options: StackOptions & { index: number }): Found {
  const { stack, index, pointer } = options;
  const above = stack.lines[index - 1];
  const below = stack.lines[index];
  const y =
    above && below
      ? (_bottom(above.rect) + below.rect.top) / 2
      : below
        ? below.rect.top - LINE_GAP_PX
        : _bottom(above!.rect) + LINE_GAP_PX;
  const { rect } = above && (!below || pointer.y < y) ? above : below!;
  return _toFound({
    ...options,
    target: {
      type: "insert",
      position: below ? below.position : above!.position + above!.nodeSize,
    },
    indicator: {
      left: rect.left,
      top: y - LINE_WIDTH_PX / 2,
      width: rect.width,
      height: LINE_WIDTH_PX,
    },
  });
}

function _findSide(
  options: LineOptions & { rect: BoxRect },
): BlockSide | undefined {
  const { rect, pointer, direction } = options;
  const offset = LogicalAxis.getInlineOffset({
    box: rect,
    clientX: pointer.x,
    direction,
  });
  const zone = Math.min(MAX_SIDE_ZONE_PX, rect.width * SIDE_ZONE_SHARE);
  if (offset >= -OUTER_SIDE_REACH_PX && offset < zone) {
    return "before";
  }
  return offset > rect.width - zone &&
    offset <= rect.width + OUTER_SIDE_REACH_PX
    ? "after"
    : undefined;
}

/** The line for something new at one side of a block or column. */
function _makeSideIndicator(
  options: LineOptions & {
    rect: BoxRect;
    side: BlockSide;

    /** The column on the other side of the new one. */
    neighbor: BoxRect | undefined;
  },
): BoxRect {
  const { line, rect, side, neighbor, direction } = options;
  const isBefore = side === "before";
  const edge = isBefore ? 0 : rect.width;
  const edgeX = LogicalAxis.getClientX({
    box: rect,
    inlineOffset: neighbor ? edge : edge + LINE_GAP_PX * (isBefore ? -1 : 1),
    direction,
  });
  const x = neighbor
    ? (edgeX +
        LogicalAxis.getClientX({
          box: neighbor,
          inlineOffset: isBefore ? neighbor.width : 0,
          direction,
        })) /
      2
    : edgeX;
  return {
    left: x - LINE_WIDTH_PX / 2,
    top: line.rect.top,
    width: LINE_WIDTH_PX,
    height: line.rect.height,
  };
}

/** The column of a row that a pointer is in or nearest to. */
function _findColumnIndex({ line, pointer }: LineOptions): number {
  const distances = line.stacks.map(({ rect }) => {
    return Math.hypot(
      Math.max(rect.left - pointer.x, pointer.x - rect.left - rect.width, 0),
      Math.max(rect.top - pointer.y, pointer.y - _bottom(rect), 0),
    );
  });
  return distances.indexOf(Math.min(...distances));
}

/** Whether the columns of a row follow each other, as on a narrow page. */
function _isStacked({ stacks }: LineBox): boolean {
  const [first, second] = stacks;
  return (
    first !== undefined &&
    second !== undefined &&
    second.rect.top >= _bottom(first.rect)
  );
}

/** A drop beside a block, or as a new column of a row. */
function _findBeside(options: LineOptions): Found {
  const { line, stack } = options;
  const isRow = line.kind === "row";
  const columnIndex = isRow ? _findColumnIndex(options) : 0;
  const rect = isRow ? line.stacks[columnIndex]!.rect : line.rect;
  const side = _findSide({ ...options, rect });
  if (!side || !stack.canHoldRows || _isStacked(line)) {
    return undefined;
  }
  const isBefore = side === "before";
  return _toFound({
    ...options,
    target: isRow
      ? {
          type: "besideColumn",
          rowPosition: line.position,
          columnIndex: columnIndex + (isBefore ? 0 : 1),
        }
      : { type: "besideBlock", position: line.position, side },
    indicator: _makeSideIndicator({
      ...options,
      rect,
      side,
      neighbor: isRow
        ? line.stacks[columnIndex + (isBefore ? -1 : 1)]?.rect
        : undefined,
    }),
  });
}

/** Whether a pointer is well inside a row or box, away from its edges. */
function _isWithin({ line, pointer }: LineOptions): boolean {
  const { left, top, width, height } = line.rect;
  const isBetweenSides =
    line.kind === "row" || (pointer.x > left && pointer.x < left + width);
  return (
    isBetweenSides &&
    pointer.y > top + EDGE_PX &&
    pointer.y < top + height - EDGE_PX
  );
}

function _isInsideRect(options: {
  rect: BoxRect;
  pointer: { x: number; y: number };
}): boolean {
  const { rect, pointer } = options;
  return (
    pointer.x >= rect.left &&
    pointer.x <= rect.left + rect.width &&
    pointer.y >= rect.top &&
    pointer.y <= rect.top + rect.height
  );
}

/** A drop on a canvas area, where the pointer holds the block's corner. */
function _findOnCanvas(options: LineOptions): Found {
  const { line, pointer, direction, itemSize } = options;
  const { rect } = line.stacks[0]!;
  const width = (itemSize.width / DataPageDocument.WIDTH_UNITS) * rect.width;
  const box = CanvasGeometry.makeBoxFromPhysicalRect({
    rect: {
      x:
        pointer.x -
        rect.left -
        (direction === "ltr" ? HOLD_PX : width - HOLD_PX),
      y: pointer.y - rect.top - HOLD_PX,
      width,
      height: itemSize.height,
    },
    surface: rect,
    direction,
  });
  const { x, y, ...size } = CanvasGeometry.makePhysicalRectFromBox({
    box,
    surfaceWidth: rect.width,
    direction,
  });
  return _toFound({
    ...options,
    target: { type: "canvas", position: line.position, box },
    indicator: { left: rect.left + x, top: rect.top + y, ...size },
  });
}

function _findInLine(options: LineOptions): Found {
  const { line, index, pointer } = options;
  if (line.kind === "canvas") {
    const onCanvas =
      !line.isStacked && _isWithin(options)
        ? _findOnCanvas(options)
        : undefined;
    const isBelow = pointer.y > line.rect.top + line.rect.height / 2;
    return (
      onCanvas ??
      _findBetween({ ...options, index: isBelow ? index + 1 : index })
    );
  }
  const inner =
    line.kind === "row"
      ? line.stacks[_findColumnIndex(options)]
      : line.stacks[0];
  const isWithin = inner !== undefined && _isWithin(options);
  const isLower = pointer.y > line.rect.top + line.rect.height / 2;
  // In a row the sides of a column come before what is in it. A box is one
  // block to its neighbors, so what is in it comes first.
  const inside =
    (line.kind === "box" || (line.kind === "row" && !isWithin)
      ? undefined
      : _findBeside(options)) ??
    (isWithin ? _findInStack({ ...options, stack: inner }) : undefined) ??
    (line.kind === "box" ? _findBeside(options) : undefined);
  if (inside !== undefined) {
    return inside;
  }
  const edge = _findBetween({ ...options, index: isLower ? index + 1 : index });
  return edge === "stay" &&
    !isWithin &&
    line.kind === "row" &&
    inner !== undefined &&
    _isInsideRect({ rect: line.rect, pointer })
    ? (_findInStack({ ...options, stack: inner }) ?? edge)
    : edge;
}

function _findInStack(options: StackOptions): Found {
  const { stack, pointer } = options;
  if (stack.lines.length === 0) {
    return undefined;
  }
  const index = stack.lines.findIndex(({ rect }) => {
    return pointer.y <= _bottom(rect);
  });
  const line = stack.lines[index];
  if (!line) {
    return _findBetween({ ...options, index: stack.lines.length });
  }
  return pointer.y < line.rect.top
    ? _findBetween({ ...options, index })
    : _findInLine({ ...options, line, index });
}

/**
 * Finds where a block being dragged would land for a pointer position, and the
 * line that shows it. Near a block's side it lands beside that block, and
 * elsewhere above or below. Inside a box or a column it lands in there, unless
 * the block cannot go there. A canvas area whose items are stacked takes
 * nothing: a block goes above or below it. Undefined when letting go would
 * change nothing.
 */
export function findDropTarget({
  page,
  ...options
}: Readonly<FindDropTargetOptions>): BlockDrop | undefined {
  const found = _findInStack({ ...options, stack: page });
  return found === "stay" ? undefined : found;
}
