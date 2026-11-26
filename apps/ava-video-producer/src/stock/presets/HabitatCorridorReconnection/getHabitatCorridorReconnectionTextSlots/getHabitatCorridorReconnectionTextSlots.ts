import {
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  HABITAT_CORRIDOR_ITEM,
  getHabitatThemeMetrics,
  getHabitatTimelineFromTheme,
} from "../HabitatCorridorReconnectionTextGeometry";
import { clearHabitatTextSlots } from "./clearHabitatTextSlots";
import { getHabitatClearanceRelations } from "./getHabitatClearanceRelations";
import { getHabitatObstacleBoxes } from "./getHabitatObstacleBoxes";
import {
  getHabitatSlotSpecs,
  type HabitatSlotSpec,
} from "./getHabitatSlotSpecs";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../HabitatCorridorReconnection.schema";

function _createHabitatSlot(
  theme: ResolvedVideoTheme,
  spec: Readonly<HabitatSlotSpec>,
): WrappedTextSlot {
  return getStockLabelSlot(
    theme,
    HABITAT_CORRIDOR_ITEM,
    spec.fieldPath,
    spec.text,
    spec.x,
    spec.y,
    spec.width,
    12,
    spec.maxLines,
  );
}

/**
 * Declares every mounted caption, decision, patch, and land-balance text slot
 * for `habitat-corridor-reconnection` with 2D obstacle and neighbor clearance.
 */
export function getHabitatCorridorReconnectionTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const metrics = getHabitatThemeMetrics(theme);
  const obstacles = getHabitatTimelineFromTheme(input, theme).flatMap(
    (pose) => {
      return getHabitatObstacleBoxes(input, pose, metrics);
    },
  );
  const baseSlots = getHabitatSlotSpecs(input).map((spec) => {
    return _createHabitatSlot(theme, spec);
  });
  const clearedTextSlots = withStockTextClearance(
    baseSlots,
    getHabitatClearanceRelations(input),
  );
  return clearHabitatTextSlots(clearedTextSlots, theme, obstacles);
}
