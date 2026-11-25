import { propEq } from "@avandar/utils";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  BOX_HALF_STROKE,
  COPY_CHIP_CORNER,
  createPickerNeighbor,
  getPickerSlotDiagnostic,
  GROUPED_VALUE_PICKER_ITEM,
  MODE_BAY_WIDTH,
} from "../GroupedValuePickerTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { PickerValueGroup } from "../getPickerGroupsFromInput";
import type { Input } from "../GroupedValuePicker.schema";
import type { PickerCopyWaypoints } from "./getPickerCopyMotion";

type CopySlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
  groups: readonly PickerValueGroup[];
  waypoints: readonly PickerCopyWaypoints[];
};

function _intersectBounds(
  first: Readonly<StockTextRectangle>,
  second: Readonly<StockTextRectangle>,
): StockTextRectangle {
  const left = Math.max(first.x, second.x);
  const top = Math.max(first.y, second.y);
  const right = Math.min(first.x + first.width, second.x + second.width);
  const bottom = Math.min(first.y + first.height, second.y + second.height);
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottom - top),
  };
}

/**
 * Returns the inner bounds of one mode frequency bay with additive
 * rounded-corner insets and an optional lower vertical cap.
 */
export function getPickerBayInnerBounds(
  slot: WrappedTextSlot,
  group: Readonly<PickerValueGroup>,
  theme: ResolvedVideoTheme,
  maxBottomY?: number,
): StockTextRectangle {
  const radius = theme.semantic.corner.chip * theme.semantic.corner.scale;
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: MODE_BAY_WIDTH,
    height: group.height,
    radius,
    stroke: BOX_HALF_STROKE,
    top: group.y,
  });
  const left = group.x + BOX_HALF_STROKE + inset;
  const right = group.x + MODE_BAY_WIDTH - BOX_HALF_STROKE - inset;
  const top = group.y + BOX_HALF_STROKE;
  const bottom = Math.min(
    group.y + group.height - BOX_HALF_STROKE,
    maxBottomY ?? group.y + group.height,
  );
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottom - top),
  };
}

function _getCopyCanvasBounds(
  waypoint: Readonly<PickerCopyWaypoints>,
): StockTextRectangle {
  const minDx = Math.min(0, waypoint.sourceX - waypoint.destX);
  const maxDx = Math.max(0, waypoint.sourceX - waypoint.destX);
  const minDy = Math.min(
    0,
    waypoint.sourceY - waypoint.destY,
    waypoint.stagingY - waypoint.destY,
  );
  const maxDy = Math.max(
    0,
    waypoint.sourceY - waypoint.destY,
    waypoint.stagingY - waypoint.destY,
  );
  const left = Math.max(STOCK_TEXT_CANVAS.x, -minDx);
  const top = Math.max(STOCK_TEXT_CANVAS.y, -minDy);
  const right = Math.min(
    STOCK_TEXT_CANVAS.width,
    STOCK_TEXT_CANVAS.width - maxDx,
  );
  const bottom = Math.min(
    STOCK_TEXT_CANVAS.height,
    STOCK_TEXT_CANVAS.height - maxDy,
  );
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottom - top),
  };
}

function _getCopyChipInnerBounds(
  base: WrappedTextSlot,
  waypoint: Readonly<PickerCopyWaypoints>,
  theme: ResolvedVideoTheme,
): StockTextRectangle {
  const cardX = waypoint.destX - 3;
  const cardY = waypoint.destY - 14;
  const copyInset = getRoundedRectInsetFromTextSlot({
    slot: base,
    width: waypoint.cardWidth,
    height: waypoint.cardHeight,
    radius: COPY_CHIP_CORNER * theme.semantic.corner.scale,
    stroke: BOX_HALF_STROKE,
    top: cardY,
  });
  return {
    x: cardX + BOX_HALF_STROKE + copyInset,
    y: cardY + BOX_HALF_STROKE,
    width: Math.max(
      0.01,
      waypoint.cardWidth - 2 * BOX_HALF_STROKE - 2 * copyInset,
    ),
    height: Math.max(0.01, waypoint.cardHeight - 2 * BOX_HALF_STROKE),
  };
}

function _buildCopySlot(
  waypoint: Readonly<PickerCopyWaypoints>,
  options: Readonly<CopySlotsOptions>,
): WrappedTextSlot {
  const { input, theme, groups } = options;
  const observation = input.observations[waypoint.index];
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      GROUPED_VALUE_PICKER_ITEM,
      ["observations", waypoint.index, "value"],
      observation.value === null ? "∅" : String(observation.value),
      waypoint.destX,
      waypoint.destY,
      128,
      12,
      2,
    ),
    slotId: `calculation.copies.${waypoint.index}`,
  };
  const copyBounds = _getCopyChipInnerBounds(base, waypoint, theme);
  const group =
    input.rule === "most-frequent"
      ? groups.find(propEq("value", observation.value))
      : undefined;
  const bounded = group
    ? _intersectBounds(copyBounds, getPickerBayInnerBounds(base, group, theme))
    : copyBounds;
  return {
    ...base,
    availableBounds: _intersectBounds(bounded, _getCopyCanvasBounds(waypoint)),
    ...getPickerSlotDiagnostic({
      theme,
      boxNeighbor: createPickerNeighbor(
        `calculation.copies.${waypoint.index}`,
        "sketch.box",
      ),
      includeTravel: true,
    }),
  };
}

/**
 * Declares `calculation.copies.<i>` slots for `getPickerCalculationSlots`.
 */
export function getPickerCopySlots(
  options: Readonly<CopySlotsOptions>,
): WrappedTextSlot[] {
  return options.waypoints.map((waypoint) => {
    return _buildCopySlot(waypoint, options);
  });
}
