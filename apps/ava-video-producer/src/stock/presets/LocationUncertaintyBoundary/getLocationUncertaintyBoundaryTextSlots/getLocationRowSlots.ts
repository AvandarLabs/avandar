import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  LOCATION_BOUNDARY_ITEM,
  type LocationThemeMetrics,
} from "../LocationUncertaintyBoundaryTextGeometry";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { LocationBuildContext } from "./getLocationDistrictSlots";

const FOCUSED_WIDTH = 370;
const FOCUSED_HEIGHT = 25;

function _createCellSlot(
  context: Readonly<LocationBuildContext>,
  fieldPath: ReadonlyArray<string | number>,
  text: string,
  placement: readonly [number, number, number],
): WrappedTextSlot {
  const [x, y, width] = placement;
  return getStockLabelSlot(
    context.theme,
    LOCATION_BOUNDARY_ITEM,
    fieldPath,
    text,
    x,
    y,
    width,
    12,
    1,
  );
}

function _createRowGroup(
  context: Readonly<LocationBuildContext>,
  index: number,
): WrappedTextSlot[] {
  const location = context.assignments[index];
  const y = 332 + index * 31;
  const districtText =
    location.district < 0 ? "?" : String(location.district + 1);
  return [
    _createCellSlot(
      context,
      ["locations", index, "pinIndex"],
      String(index + 1),
      [444, y, 24],
    ),
    _createCellSlot(
      context,
      ["assignments", index, "rowIndex"],
      String(index + 1),
      [480, y, 24],
    ),
    _createCellSlot(context, ["assignments", index, "label"], location.label, [
      515,
      y,
      280,
    ]),
    _createCellSlot(context, ["assignments", index, "district"], districtText, [
      815,
      y,
      24,
    ]),
  ];
}

/** Computes rounded-rect interior bounds for one slot in the focused row. */
export function getFocusedRowInteriorBounds(
  slot: Readonly<WrappedTextSlot>,
  rowIndex: number,
  metrics: Readonly<LocationThemeMetrics>,
): StockTextRectangle {
  const boxY = 315 + rowIndex * 31;
  const cornerInset = getRoundedRectInsetFromTextSlot({
    slot,
    width: FOCUSED_WIDTH,
    height: FOCUSED_HEIGHT,
    radius: metrics.chipRadius,
    stroke: metrics.defaultHalf,
    top: boxY,
  });
  const left = 472 + metrics.defaultHalf + cornerInset;
  const right = 472 + FOCUSED_WIDTH - metrics.defaultHalf - cornerInset;
  const top = boxY + metrics.defaultHalf;
  const bottom = boxY + FOCUSED_HEIGHT - metrics.defaultHalf;
  return getIntersectedStockBounds(STOCK_TEXT_CANVAS, {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottom - top),
  });
}

/** Creates base pin index and assignment-row slots before text clearance. */
export function getLocationRowSlots(
  context: Readonly<LocationBuildContext>,
): WrappedTextSlot[] {
  return context.assignments.flatMap((_location, index) => {
    return _createRowGroup(context, index);
  });
}
