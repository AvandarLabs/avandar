import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import {
  getStockTextPaint,
  type StockTextNeighbors,
} from "../../../primitives/stockTextSlots";
import {
  CELL_UNIT_HALF_STROKE,
  getCellSlotVerticalBands,
  type CellThemeMetrics,
} from "../CellNormalizationTextGeometry";
import type {
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";

/** Row-local frame left coordinate. */
export const CELL_ROW_BOX_LEFT = 64;
/** Row-local frame width. */
export const CELL_ROW_BOX_WIDTH = 832;

const ROW_BOX_HEIGHT = 82;
const SIDE_RAIL_X = 496;
const BRACKET_TOP = 6 - CELL_UNIT_HALF_STROKE;
const BRACKET_TOP_ARM_BOTTOM = 6 + CELL_UNIT_HALF_STROKE;
const BRACKET_BOTTOM_ARM_TOP = 32 - CELL_UNIT_HALF_STROKE;
const BRACKET_BOTTOM = 32 + CELL_UNIT_HALF_STROKE;
const LEFT_BRACKET_INNER = 75 + CELL_UNIT_HALF_STROKE;
const RIGHT_BRACKET_INNER = 473 - CELL_UNIT_HALF_STROKE;
const RIGHT_BRACKET_OUTER = 473 + CELL_UNIT_HALF_STROKE;

type RowLaneIds = {
  topIds: string[];
  midId?: string;
  bottomId?: string;
  rightId?: string;
};

function _doOverlapVertically(
  first: TextSlot | undefined,
  second: TextSlot | undefined,
): boolean {
  if (!first || !second) {
    return false;
  }
  const firstPaint = getStockTextPaint(first);
  const secondPaint = getStockTextPaint(second);
  if (!firstPaint || !secondPaint) {
    return false;
  }
  return (
    firstPaint.yMax > secondPaint.yMin && firstPaint.yMin < secondPaint.yMax
  );
}

function _getBracketClampedHorizontal(
  slot: TextSlot,
  side: "left" | "right",
  left: number,
  right: number,
): { left: number; right: number } {
  const bands = getCellSlotVerticalBands(slot);
  const hitsArm = bands.some((band) => {
    return (
      (band.yMax > BRACKET_TOP && band.yMin < BRACKET_TOP_ARM_BOTTOM) ||
      (band.yMax > BRACKET_BOTTOM_ARM_TOP && band.yMin < BRACKET_BOTTOM)
    );
  });
  const hitsBar = bands.some((band) => {
    return band.yMax > BRACKET_TOP && band.yMin < BRACKET_BOTTOM;
  });
  if (side === "right") {
    return {
      left: hitsBar ? Math.max(left, RIGHT_BRACKET_OUTER) : left,
      right,
    };
  }
  if (hitsArm) {
    return { left: Math.max(left, 80), right: Math.min(right, 468) };
  }
  if (hitsBar) {
    return {
      left: Math.max(left, LEFT_BRACKET_INNER),
      right: Math.min(right, RIGHT_BRACKET_INNER),
    };
  }
  return { left, right };
}

function _getRowLaneIds(
  index: number,
  isInline: boolean,
  isChanged: boolean,
  showEditLabels: boolean,
): RowLaneIds {
  return {
    topIds: isChanged
      ? [`rows.${index}.before`, `rows.${index}.after`]
      : [`rows.${index}.before`],
    midId: isInline
      ? `rows.${index}.retainedSublabel`
      : showEditLabels
        ? `rows.${index}.editSublabel`
        : undefined,
    bottomId: isInline
      ? `rows.${index}.retained`
      : showEditLabels
        ? `rows.${index}.editLabel`
        : undefined,
    rightId: isInline
      ? showEditLabels
        ? `rows.${index}.editLabel`
        : undefined
      : `rows.${index}.retained`,
  };
}

function _getOverlappingLeftIds(
  slots: readonly TextSlot[],
  leftIds: readonly string[],
  rightId: string | undefined,
): string[] {
  if (!rightId) {
    return [];
  }
  const slotById = new Map(
    slots.map((slot) => {
      return [slot.slotId, slot];
    }),
  );
  const rightSlot = slotById.get(rightId);
  return leftIds.filter((id) => {
    return _doOverlapVertically(slotById.get(id), rightSlot);
  });
}

/**
 * Computes row-local inner bounds clearing rounded corners, side rail, and
 * edit brackets for `getCellRowSlots`.
 */
export function getCellRowSlotBounds(
  slot: TextSlot,
  side: "left" | "right",
  isInline: boolean,
  isChanged: boolean,
  metrics: CellThemeMetrics,
): StockTextRectangle {
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: CELL_ROW_BOX_WIDTH,
    height: ROW_BOX_HEIGHT,
    radius: metrics.rowRadius,
    stroke: CELL_UNIT_HALF_STROKE,
    top: 0,
  });
  const boxLeft = CELL_ROW_BOX_LEFT + CELL_UNIT_HALF_STROKE + inset;
  const boxRight =
    CELL_ROW_BOX_LEFT + CELL_ROW_BOX_WIDTH - CELL_UNIT_HALF_STROKE - inset;
  const railLeft =
    !isInline && side === "right"
      ? Math.max(boxLeft, SIDE_RAIL_X + metrics.railHalf)
      : boxLeft;
  const railRight =
    !isInline && side === "left"
      ? Math.min(boxRight, SIDE_RAIL_X - metrics.railHalf)
      : boxRight;
  const horizontal = isChanged
    ? _getBracketClampedHorizontal(slot, side, railLeft, railRight)
    : { left: railLeft, right: railRight };
  return {
    x: horizontal.left,
    y: CELL_UNIT_HALF_STROKE,
    width: Math.max(0.01, horizontal.right - horizontal.left),
    height: Math.max(0.01, ROW_BOX_HEIGHT - 2 * CELL_UNIT_HALF_STROKE),
  };
}

function _buildLowerRelations(
  lanes: RowLaneIds,
  rightFor: (id: string) => string[] | undefined,
): StockTextNeighbors[] {
  const { topIds, midId, bottomId } = lanes;
  return [
    ...(midId
      ? [
          {
            slotId: midId,
            above: topIds,
            below: bottomId ? [bottomId] : undefined,
            right: rightFor(midId),
          },
        ]
      : []),
    ...(bottomId
      ? [
          {
            slotId: bottomId,
            above: [...topIds, ...(midId ? [midId] : [])],
            right: rightFor(bottomId),
          },
        ]
      : []),
  ];
}

/**
 * Returns transitive row-local text clearance relations for `getCellRowSlots`.
 */
export function getCellRowClearanceRelations(
  index: number,
  slots: readonly TextSlot[],
  isInline: boolean,
  isChanged: boolean,
  showEditLabels: boolean,
): StockTextNeighbors[] {
  const lanes = _getRowLaneIds(index, isInline, isChanged, showEditLabels);
  const lowerIds = [
    ...(lanes.midId ? [lanes.midId] : []),
    ...(lanes.bottomId ? [lanes.bottomId] : []),
  ];
  const overlappingLeftIds = _getOverlappingLeftIds(
    slots,
    [...lanes.topIds, ...lowerIds],
    lanes.rightId,
  );
  const rightFor = (id: string): string[] | undefined => {
    return lanes.rightId && overlappingLeftIds.includes(id)
      ? [lanes.rightId]
      : undefined;
  };
  return [
    ...lanes.topIds.map((id) => {
      return {
        slotId: id,
        below: lowerIds.length ? lowerIds : undefined,
        right: rightFor(id),
      };
    }),
    ..._buildLowerRelations(lanes, rightFor),
    ...(lanes.rightId && overlappingLeftIds.length
      ? [{ slotId: lanes.rightId, left: overlappingLeftIds }]
      : []),
  ];
}
