import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  HABITAT_CORRIDOR_ITEM,
  createHabitatNeighbor,
  getHabitatSlotDiagnostic,
  getHabitatThemeMetrics,
  getHabitatTimelineFromTheme,
} from "../HabitatCorridorReconnectionTextGeometry";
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
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../HabitatCorridorReconnection.schema";

const CANVAS_EDGES = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
} as const;

function _buildHabitatSlot(
  theme: ResolvedVideoTheme,
  obstacles: readonly StockObstacleBox[],
  spec: Readonly<HabitatSlotSpec>,
): WrappedTextSlot {
  const baseSlot = getStockLabelSlot(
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
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: CANVAS_EDGES,
      obstacles,
    }),
    ...getHabitatSlotDiagnostic({
      theme,
      boxNeighbor: spec.hasBoxNeighbor
        ? createHabitatNeighbor("corridor.planControl", "sketch.box")
        : undefined,
      shapeNeighbor: spec.hasShapeNeighbor
        ? createHabitatNeighbor("corridor.planShape", "sketch.shape")
        : undefined,
      motionNeighbor: createHabitatNeighbor(
        "corridor.motion",
        "motion.travel.easing",
      ),
    }),
  };
}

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
  const slots = getHabitatSlotSpecs(input).map((spec) => {
    return _buildHabitatSlot(theme, obstacles, spec);
  });
  return withStockTextClearance(slots, getHabitatClearanceRelations(input)).map(
    _clampClearedSlot,
  );
}
