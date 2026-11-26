import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { withStockTextClearance } from "../../../primitives/stockTextSlots";
import {
  getMaterialThemeMetrics,
  getMaterialTimelineFromTheme,
} from "../ComponentMaterialReturnTextGeometry";
import { getMaterialBalanceFromInput } from "../getMaterialBalanceFromInput";
import { getMaterialClearanceRelations } from "./getMaterialClearanceRelations";
import { getMaterialCopyAndLegendSlots } from "./getMaterialCopyAndLegendSlots";
import { getMaterialPartSlots } from "./getMaterialPartSlots";
import { getMaterialQuantitySlots } from "./getMaterialQuantitySlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ComponentMaterialReturn.schema";

type MaterialSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

function _clampClearedSlot(slot: TextSlot): TextSlot {
  return slot.availableBounds
    ? {
        ...slot,
        availableBounds: getIntersectedStockBounds(
          slot.availableBounds,
          slot.availableBounds,
        ),
      }
    : slot;
}

/**
 * Declares every painted text slot in `component-material-return` from
 * authored input and resolved theme tokens without React or motion hooks.
 */
export function getComponentMaterialReturnTextSlots({
  input,
  theme,
}: Readonly<MaterialSlotsOptions>): TextSlot[] {
  const metrics = getMaterialThemeMetrics(input, theme);
  const timeline = getMaterialTimelineFromTheme(input, theme);
  const assembled = getMaterialBalanceFromInput(input).assembled;
  const context = { input, theme, metrics, timeline, assembled };
  const quantitySlots = getMaterialQuantitySlots(context);
  const rawSlots = [
    ...getMaterialCopyAndLegendSlots(context),
    ...getMaterialPartSlots(context),
    ...quantitySlots,
  ];
  return withStockTextClearance(
    rawSlots,
    getMaterialClearanceRelations(input, quantitySlots.length > 0),
  ).map(_clampClearedSlot);
}
