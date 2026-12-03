import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  BOX_HALF_STROKE,
  createLockNeighbor,
  getLockSlotDiagnostic,
  OP_Y_BASE,
  OP_Y_STEP,
  ORDERED_LOCK_ITEM,
  TILE_HEIGHT,
  TILE_LIFT_ARC,
  TRAY_X_BASE,
  TRAY_Y,
} from "../OrderedLockTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../OrderedLockAcquisition.schema";

type CaptionOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

function _buildTopCaptionSlot(
  theme: ResolvedVideoTheme,
  field: "before" | "after",
  text: string,
): WrappedTextSlot {
  const base = getStockLabelSlot(
    theme,
    ORDERED_LOCK_ITEM,
    ["copy", field],
    text,
    50,
    30,
    850,
    14,
    1,
  );
  const trayLeft = TRAY_X_BASE - BOX_HALF_STROKE;
  const overlapsTrayX = getStockSlotLineBounds(base).some((line) => {
    return line.xMax > trayLeft;
  });
  const bottom = overlapsTrayX
    ? TRAY_Y - BOX_HALF_STROKE
    : STOCK_TEXT_CANVAS.height;
  return {
    ...base,
    availableBounds: {
      x: STOCK_TEXT_CANVAS.x,
      y: STOCK_TEXT_CANVAS.y,
      width: STOCK_TEXT_CANVAS.width,
      height: Math.max(0.01, bottom - STOCK_TEXT_CANVAS.y),
    },
    ...getLockSlotDiagnostic({
      theme,
      boxNeighbor: overlapsTrayX
        ? createLockNeighbor("resources.0.tray", "sketch.box")
        : undefined,
      includeTravel: overlapsTrayX,
    }),
  };
}

function _getOp1TileBottom(input: Readonly<Input>): number {
  const op1Lifts =
    input.operations[1].requestedIds[1] !== input.resources[1].id;
  return (
    OP_Y_BASE +
    OP_Y_STEP +
    (op1Lifts ? TILE_LIFT_ARC : 0) +
    TILE_HEIGHT +
    BOX_HALF_STROKE
  );
}

function _buildContextSlot({
  input,
  theme,
}: Readonly<CaptionOptions>): WrappedTextSlot {
  const base = getStockLabelSlot(
    theme,
    ORDERED_LOCK_ITEM,
    ["copy", "context"],
    input.copy.context,
    50,
    595,
    850,
    14,
    1,
  );
  const overlapsTileX = getStockSlotLineBounds(base).some((line) => {
    return line.xMax > TRAY_X_BASE - BOX_HALF_STROKE;
  });
  const top = overlapsTileX ? _getOp1TileBottom(input) : STOCK_TEXT_CANVAS.y;
  const tileNeighbor = createLockNeighbor(
    "operations.1.requests.1.tile",
    "sketch.box",
  );
  return {
    ...base,
    availableBounds: {
      x: STOCK_TEXT_CANVAS.x,
      y: top,
      width: STOCK_TEXT_CANVAS.width,
      height: Math.max(0.01, STOCK_TEXT_CANVAS.height - top),
    },
    ...getLockSlotDiagnostic({
      theme,
      boxNeighbor: overlapsTileX ? tileNeighbor : undefined,
      motionNeighbor: tileNeighbor,
      includeTravel: true,
    }),
  };
}

/**
 * Declares `copy.before`, `copy.after`, and `copy.context` for
 * `getOrderedLockTextSlots`.
 */
export function getOrderedLockCaptionSlots({
  input,
  theme,
}: Readonly<CaptionOptions>): WrappedTextSlot[] {
  return [
    _buildTopCaptionSlot(theme, "before", input.copy.before),
    _buildTopCaptionSlot(theme, "after", input.copy.after),
    _buildContextSlot({ input, theme }),
  ];
}
