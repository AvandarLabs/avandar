import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import { MISSED_VISIT_ITEM } from "../MissedVisitReconnectTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../MissedVisitReconnect.schema";

function _createPlaceSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  const specs = [
    { key: "homeLabel" as const, x: 32, width: 230 },
    { key: "calendarLabel" as const, x: 485, width: 220 },
    { key: "clinicLabel" as const, x: 745, width: 185 },
  ];
  return specs.map((spec) => {
    return getStockLabelSlot(
      theme,
      MISSED_VISIT_ITEM,
      ["places", spec.key],
      input.places[spec.key],
      spec.x,
      75,
      spec.width,
      12,
      3,
    );
  });
}

function _createCaseSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  return input.cases.map((item, index) => {
    return getStockLabelSlot(
      theme,
      MISSED_VISIT_ITEM,
      ["cases", index, "label"],
      item.label,
      32,
      154 + index * 48,
      165,
      12,
      3,
    );
  });
}

/**
 * Declares scene heading, place headers, and case row label slots before
 * directional text-to-text and obstacle clearance.
 */
export function getMissedVisitSettingAndCaseSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  return [
    getStockLabelSlot(
      theme,
      MISSED_VISIT_ITEM,
      ["sceneLabel"],
      input.sceneLabel,
      32,
      30,
      700,
      12,
      3,
    ),
    ..._createPlaceSlots(input, theme),
    ..._createCaseSlots(input, theme),
  ];
}
