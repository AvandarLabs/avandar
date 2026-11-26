import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  TRAVEL_FRONTIER_ITEM,
  getTravelFrontierThemeMetrics,
} from "../TravelTimeNetworkFrontierTextGeometry";
import { getTravelFrontierClearanceRelations } from "./getTravelFrontierClearanceRelations";
import { getTravelFrontierLedgerAndRoadSlots } from "./getTravelFrontierLedgerAndRoadSlots";
import { getTravelFrontierMapObstacles } from "./getTravelFrontierObstacles";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../TravelTimeNetworkFrontier.schema";

const CANVAS_EDGES = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
} as const;

function _buildClearedHeaderSlot(
  baseSlot: WrappedTextSlot,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot {
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: CANVAS_EDGES,
      obstacles,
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
 * Declares all header, marker, destination ledger, and optional road cost
 * text slots for `travel-time-network-frontier`.
 */
export function getTravelTimeNetworkFrontierTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const metrics = getTravelFrontierThemeMetrics(theme);
  const mapObstacles = getTravelFrontierMapObstacles(input, metrics);
  const modeSlot = _buildClearedHeaderSlot(
    getStockLabelSlot(
      theme,
      TRAVEL_FRONTIER_ITEM,
      ["modeLabel"],
      input.modeLabel,
      40,
      38,
      880,
      20,
      2,
    ),
    mapObstacles,
  );
  const budgetSlot = _buildClearedHeaderSlot(
    getStockLabelSlot(
      theme,
      TRAVEL_FRONTIER_ITEM,
      ["budgetMinutes"],
      `≤ ${input.budgetMinutes} minutes`,
      540,
      100,
      380,
      20,
      2,
    ),
    mapObstacles,
  );
  const detailSlots = getTravelFrontierLedgerAndRoadSlots(
    input,
    theme,
    metrics,
    mapObstacles,
  );
  return withStockTextClearance(
    [modeSlot, budgetSlot, ...detailSlots],
    getTravelFrontierClearanceRelations(input),
  ).map(_clampClearedSlot);
}
