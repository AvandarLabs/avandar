import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import { getLiteralDataTextSlot } from "../../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import {
  BOX_HALF_STROKE,
  createLockNeighbor,
  getLockKeyOuterRadius,
  getLockSlotDiagnostic,
  KEY_REST_Y,
  KEY_X_BASE,
  LOCK_TILE_CORNER,
  ORDERED_LOCK_ITEM,
  TRAY_HEIGHT,
  TRAY_WIDTH,
  TRAY_X_BASE,
  TRAY_X_STEP,
  TRAY_Y,
} from "../OrderedLockTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../OrderedLockAcquisition.schema";

type ResourceOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

function _getTrayBounds(
  slot: TextSlot,
  index: number,
  theme: ResolvedVideoTheme,
  clampAgainstKey: boolean,
): StockTextRectangle {
  const trayX = TRAY_X_BASE + index * TRAY_X_STEP;
  const radius = LOCK_TILE_CORNER * theme.semantic.corner.scale;
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: TRAY_WIDTH,
    height: TRAY_HEIGHT,
    radius,
    stroke: BOX_HALF_STROKE,
    top: TRAY_Y,
  });
  const left = trayX + BOX_HALF_STROKE + inset;
  const trayRight = trayX + TRAY_WIDTH - BOX_HALF_STROKE - inset;
  const keyLeft =
    KEY_X_BASE + index * TRAY_X_STEP - getLockKeyOuterRadius(theme);
  const right = clampAgainstKey ? Math.min(trayRight, keyLeft) : trayRight;
  const top = TRAY_Y + BOX_HALF_STROKE;
  const bottom = TRAY_Y + TRAY_HEIGHT - BOX_HALF_STROKE;
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottom - top),
  };
}

function _buildResourceLabelSlot(
  resource: Input["resources"][number],
  index: number,
  theme: ResolvedVideoTheme,
): WrappedTextSlot {
  const base = getStockLabelSlot(
    theme,
    ORDERED_LOCK_ITEM,
    ["resources", index, "label"],
    resource.label,
    350 + index * TRAY_X_STEP,
    72,
    190,
    14,
    3,
  );
  const keyTop = KEY_REST_Y - getLockKeyOuterRadius(theme);
  const overlapsKeyY = getStockSlotLineBounds(base).some((line) => {
    return line.yMax > keyTop;
  });
  return {
    ...base,
    availableBounds: _getTrayBounds(base, index, theme, overlapsKeyY),
    ...getLockSlotDiagnostic({
      theme,
      boxNeighbor: createLockNeighbor(`resources.${index}.tray`, "sketch.box"),
      shapeNeighbor: createLockNeighbor(
        `resources.${index}.key`,
        "sketch.shape",
      ),
      includeTravel: true,
    }),
  };
}

function _buildResourceIdSlot(
  resource: Input["resources"][number],
  index: number,
  theme: ResolvedVideoTheme,
): SingleLineTextSlot {
  const base = getLiteralDataTextSlot({
    theme,
    item: ORDERED_LOCK_ITEM,
    slotId: `resources.${index}.id`,
    fieldPath: ["resources", index, "id"],
    text: resource.id,
    x: 350 + index * TRAY_X_STEP,
    y: 128,
    width: TRAY_WIDTH - 10,
  });
  return {
    ...base,
    availableBounds: _getTrayBounds(base, index, theme, true),
    ...getLockSlotDiagnostic({
      theme,
      boxNeighbor: createLockNeighbor(`resources.${index}.tray`, "sketch.box"),
      shapeNeighbor: createLockNeighbor(
        `resources.${index}.key`,
        "sketch.shape",
      ),
      includeTravel: true,
    }),
  };
}

/**
 * Declares resource tray labels and literal IDs for `getOrderedLockTextSlots`.
 */
export function getOrderedLockResourceSlots({
  input,
  theme,
}: Readonly<ResourceOptions>): TextSlot[] {
  return input.resources.flatMap((resource, index) => {
    return [
      _buildResourceLabelSlot(resource, index, theme),
      _buildResourceIdSlot(resource, index, theme),
    ];
  });
}
