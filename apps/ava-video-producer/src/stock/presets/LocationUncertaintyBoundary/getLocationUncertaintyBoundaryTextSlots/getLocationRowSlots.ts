import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  LOCATION_BOUNDARY_ITEM,
  createLocationNeighbor,
  getLocationSlotDiagnostic,
  type LocationThemeMetrics,
} from "../LocationUncertaintyBoundaryTextGeometry";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { LocationBuildContext } from "./getLocationDistrictSlots";

const FOCUSED_WIDTH = 370;
const FOCUSED_HEIGHT = 25;

const CANVAS_EDGES = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
} as const;

function _getFocusedInteriorBounds(
  slot: WrappedTextSlot,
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

function _getRowBaseSlots(
  context: Readonly<LocationBuildContext>,
  index: number,
): WrappedTextSlot[] {
  const location = context.assignments[index];
  const y = 332 + index * 31;
  return [
    getStockLabelSlot(
      context.theme,
      LOCATION_BOUNDARY_ITEM,
      ["assignments", index, "rowIndex"],
      String(index + 1),
      480,
      y,
      24,
      12,
      1,
    ),
    getStockLabelSlot(
      context.theme,
      LOCATION_BOUNDARY_ITEM,
      ["assignments", index, "label"],
      location.label,
      515,
      y,
      280,
      12,
      1,
    ),
    getStockLabelSlot(
      context.theme,
      LOCATION_BOUNDARY_ITEM,
      ["assignments", index, "district"],
      location.district < 0 ? "?" : String(location.district + 1),
      815,
      y,
      24,
      12,
      1,
    ),
  ];
}

function _buildRowDiagnostic(
  context: Readonly<LocationBuildContext>,
): ReturnType<typeof getLocationSlotDiagnostic> {
  return getLocationSlotDiagnostic({
    theme: context.theme,
    boxNeighbor: createLocationNeighbor("assignments.focusedBox", "sketch.box"),
    shapeNeighbor: createLocationNeighbor(
      "assignments.brackets",
      "sketch.shape",
    ),
    motionNeighbor: createLocationNeighbor(
      "assignments.motion",
      "motion.reveal.easing",
    ),
  });
}

function _buildRowGroup(
  context: Readonly<LocationBuildContext>,
  index: number,
  obstaclesWithFocus: readonly StockObstacleBox[],
  obstaclesWithoutFocus: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  const isFocused = index === context.focusedIndex;
  const diagnostic = _buildRowDiagnostic(context);
  const pinSlot = getStockLabelSlot(
    context.theme,
    LOCATION_BOUNDARY_ITEM,
    ["locations", index, "pinIndex"],
    String(index + 1),
    444,
    332 + index * 31,
    24,
    12,
    1,
  );
  const clearedPin: WrappedTextSlot = {
    ...pinSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(pinSlot),
      initial: CANVAS_EDGES,
      obstacles: obstaclesWithFocus,
    }),
    ...diagnostic,
  };
  const rowSlots = _getRowBaseSlots(context, index).map((slot) => {
    const cleared = getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(slot),
      initial: CANVAS_EDGES,
      obstacles: isFocused ? obstaclesWithoutFocus : obstaclesWithFocus,
    });
    const availableBounds = isFocused
      ? getIntersectedStockBounds(
          cleared,
          _getFocusedInteriorBounds(slot, index, context.metrics),
        )
      : cleared;
    return { ...slot, availableBounds, ...diagnostic };
  });
  return [clearedPin, ...rowSlots];
}

/** Builds pin index and assignment-row slots with focused rounded bounds. */
export function getLocationRowSlots(
  context: Readonly<LocationBuildContext>,
  obstaclesWithFocus: readonly StockObstacleBox[],
  obstaclesWithoutFocus: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  return context.assignments.flatMap((_location, index) => {
    return _buildRowGroup(
      context,
      index,
      obstaclesWithFocus,
      obstaclesWithoutFocus,
    );
  });
}
