import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  OUTREACH_ITEM,
  getOutreachHouseholdPoint,
} from "../OutreachHouseholdRevisitsTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../OutreachHouseholdRevisits.schema";

function _createMapIndexSlot(
  theme: ResolvedVideoTheme,
  household: Readonly<Input["households"][number]>,
  index: number,
): WrappedTextSlot {
  const point = getOutreachHouseholdPoint(household);
  return {
    item: OUTREACH_ITEM,
    slotId: `households.${index}.mapIndex`,
    fieldPath: ["households", index, "id"],
    tokenPath: "text.graphic.data",
    text: String(index + 1),
    role: theme.semantic.text.graphic.data,
    x: point.x,
    y: point.y + 1,
    width: 30,
    fontSize: 14,
    maxLines: 1,
    anchor: "middle",
    normalizeWhitespace: true,
    breakLongWords: false,
    availableBounds: STOCK_TEXT_CANVAS,
  };
}

function _createListIndexSlot(
  theme: ResolvedVideoTheme,
  index: number,
  rowY: number,
): WrappedTextSlot {
  return {
    item: OUTREACH_ITEM,
    slotId: `households.${index}.listIndex`,
    fieldPath: ["households", index, "id"],
    tokenPath: "text.graphic.data",
    text: String(index + 1),
    role: theme.semantic.text.graphic.data,
    x: 615,
    y: rowY,
    width: 25,
    fontSize: 12,
    maxLines: 1,
    normalizeWhitespace: true,
    breakLongWords: false,
    availableBounds: STOCK_TEXT_CANVAS,
  };
}

function _createListLabelSlot(
  theme: ResolvedVideoTheme,
  label: string,
  index: number,
  rowY: number,
): WrappedTextSlot {
  return getStockLabelSlot(
    theme,
    OUTREACH_ITEM,
    ["households", index, "label"],
    label,
    650,
    rowY,
    270,
    12,
    2,
  );
}

/**
 * Declares scene heading, map caption, house index digits, and household list
 * rows before directional text-to-text and obstacle clearance.
 */
export function getOutreachMapAndHouseholdSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  const sceneSlot = getStockLabelSlot(
    theme,
    OUTREACH_ITEM,
    ["sceneLabel"],
    input.sceneLabel,
    50,
    38,
    850,
    14,
    2,
  );
  const mapSlot = getStockLabelSlot(
    theme,
    OUTREACH_ITEM,
    ["copy", "map"],
    input.copy.map,
    50,
    78,
    540,
    14,
    3,
  );
  const householdSlots = input.households.flatMap((household, index) => {
    const rowY = 112 + index * 38;
    return [
      _createMapIndexSlot(theme, household, index),
      _createListIndexSlot(theme, index, rowY),
      _createListLabelSlot(theme, household.label, index, rowY),
    ];
  });
  return [sceneSlot, mapSlot, ...householdSlots];
}
