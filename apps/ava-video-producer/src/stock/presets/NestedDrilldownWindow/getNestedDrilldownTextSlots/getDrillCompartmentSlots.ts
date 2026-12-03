import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getLiteralDataTextSlot } from "../../../primitives/LiteralDataText/getLiteralDataTextSlot";
import {
  BOX_HALF_STROKE,
  COMPARTMENT_WIDTH,
  createDrillNeighbor,
  getDrillParentGroups,
  getDrillSelectionHalfStroke,
  getDrillSlotDiagnostic,
  getDrillSubgroups,
  NESTED_DRILLDOWN_ITEM,
  PARENT_END_HEIGHT,
  PARENT_GROUP_CORNER,
  PARENT_START_HEIGHT,
  PARENT_Y,
  WINDOW_Y,
} from "../NestedDrilldownTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../NestedDrilldownWindow.schema";

function _hasNonDetailRecordInParent(
  input: Readonly<Input>,
  group: string,
): boolean {
  return input.records.some((record) => {
    if (record.groups[0] !== group) {
      return false;
    }
    return !input.selectionPath.every((value, pathIndex) => {
      return record.groups[pathIndex] === value;
    });
  });
}

function _getParentCornerInset(
  slot: SingleLineTextSlot,
  theme: ResolvedVideoTheme,
): number {
  const radius = PARENT_GROUP_CORNER * theme.semantic.corner.scale;
  const startInset = getRoundedRectInsetFromTextSlot({
    slot,
    width: COMPARTMENT_WIDTH,
    height: PARENT_START_HEIGHT,
    radius,
    stroke: BOX_HALF_STROKE,
    top: PARENT_Y,
  });
  const endInset = getRoundedRectInsetFromTextSlot({
    slot,
    width: COMPARTMENT_WIDTH,
    height: PARENT_END_HEIGHT,
    radius,
    stroke: BOX_HALF_STROKE,
    top: PARENT_Y,
  });
  return Math.max(startInset, endInset);
}

function _getParentCompartmentBounds(
  slot: SingleLineTextSlot,
  x: number,
  group: string,
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): StockTextRectangle {
  const isSelected = group === input.selectionPath[0];
  const cornerInset = _getParentCornerInset(slot, theme);
  const frameStroke = isSelected
    ? getDrillSelectionHalfStroke(input, theme)
    : BOX_HALF_STROKE;
  const left = Math.max(x + BOX_HALF_STROKE + cornerInset, x + frameStroke);
  const right = Math.min(
    x + COMPARTMENT_WIDTH - BOX_HALF_STROKE - cornerInset,
    x + COMPARTMENT_WIDTH - frameStroke,
  );
  const top = PARENT_Y + frameStroke;
  const hasRecedingSlip = _hasNonDetailRecordInParent(input, group);
  const bottom = Math.min(
    PARENT_Y + PARENT_END_HEIGHT - BOX_HALF_STROKE,
    hasRecedingSlip ? 210 - BOX_HALF_STROKE : 214 - BOX_HALF_STROKE,
  );
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottom - top),
  };
}

/**
 * Declares `parentGroups.<g>.label` slots for `getNestedDrilldownTextSlots`.
 */
export function getDrillParentCompartmentSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): SingleLineTextSlot[] {
  return getDrillParentGroups(input).map((group, index) => {
    const x = 44 + index * 292;
    const base = getLiteralDataTextSlot({
      theme,
      item: NESTED_DRILLDOWN_ITEM,
      slotId: `parentGroups.${index}.label`,
      fieldPath: ["records"],
      text: group,
      x: x + 12,
      y: 196,
      width: COMPARTMENT_WIDTH - 12,
    });
    return {
      ...base,
      availableBounds: _getParentCompartmentBounds(
        base,
        x,
        group,
        input,
        theme,
      ),
      ...getDrillSlotDiagnostic({
        theme,
        boxNeighbor: createDrillNeighbor(
          `parentGroups.${index}.compartment`,
          "sketch.box",
        ),
        includeReveal: true,
      }),
    };
  });
}

/**
 * Declares optional `subgroups.<s>.label` slots for
 * `getNestedDrilldownTextSlots`.
 */
export function getDrillSubgroupCompartmentSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): SingleLineTextSlot[] {
  if (input.selectionPath.length < 2) {
    return [];
  }
  const selectionHalf = getDrillSelectionHalfStroke(input, theme);
  return getDrillSubgroups(input).map((group, index) => {
    const x = 44 + index * 292;
    const isSelected = group === input.selectionPath[1];
    const strokeHalf = isSelected ? selectionHalf : BOX_HALF_STROKE;
    const base = getLiteralDataTextSlot({
      theme,
      item: NESTED_DRILLDOWN_ITEM,
      slotId: `subgroups.${index}.label`,
      fieldPath: ["records"],
      text: group,
      x: x + 12,
      y: 310,
      width: COMPARTMENT_WIDTH - 12,
    });
    const left = x + strokeHalf;
    const right = x + COMPARTMENT_WIDTH - strokeHalf;
    const top = WINDOW_Y + selectionHalf;
    const bottom = 324 - BOX_HALF_STROKE;
    return {
      ...base,
      availableBounds: {
        x: left,
        y: top,
        width: Math.max(0.01, right - left),
        height: Math.max(0.01, bottom - top),
      },
      ...getDrillSlotDiagnostic({
        theme,
        boxNeighbor: createDrillNeighbor(
          `subgroups.${index}.compartment`,
          "sketch.box",
        ),
        includeReveal: true,
      }),
    };
  });
}
