import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { withStockTextClearance } from "../../../primitives/stockTextSlots";
import {
  OUTREACH_STROKE_HALF,
  getOutreachHouseOuterBox,
  getOutreachHouseholdMaxStrokeHalf,
  getOutreachHouseholdPoint,
  getOutreachThemeMetrics,
  getOutreachTimelineFromTheme,
  getOutreachWorkerBoxes,
  type OutreachThemeMetrics,
} from "../OutreachHouseholdRevisitsTextGeometry";
import { getOutreachClearanceRelations } from "./getOutreachClearanceRelations";
import { getOutreachLedgerSlots } from "./getOutreachLedgerSlots";
import { getOutreachMapAndHouseholdSlots } from "./getOutreachMapAndHouseholdSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../OutreachHouseholdRevisits.schema";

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

function _getMapRegionObstacles(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: Readonly<OutreachThemeMetrics>,
): StockObstacleBox[] {
  const houseBoxes = input.households.map((household) => {
    const point = getOutreachHouseholdPoint(household);
    const strokeHalf = getOutreachHouseholdMaxStrokeHalf(
      input,
      household.id,
      metrics,
    );
    return getOutreachHouseOuterBox(point, strokeHalf);
  });
  const leaderBoxes = input.households.map((household, index) => {
    const point = getOutreachHouseholdPoint(household);
    const rowY = 112 + index * 38;
    return {
      xMin: point.x + 19 - OUTREACH_STROKE_HALF,
      xMax: 600 + OUTREACH_STROKE_HALF,
      yMin: Math.min(point.y, rowY) - OUTREACH_STROKE_HALF,
      yMax: Math.max(point.y, rowY) + OUTREACH_STROKE_HALF,
    };
  });
  const timeline = getOutreachTimelineFromTheme(input, theme);
  const workerBoxes = getOutreachWorkerBoxes(
    timeline,
    metrics.personStrokeHalf,
  );
  return [...houseBoxes, ...leaderBoxes, ...workerBoxes];
}

/**
 * Declares every scene heading, map caption, house index, household list row,
 * and animated ledger text slot for `outreach-household-revisits`.
 */
export function getOutreachHouseholdRevisitsTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const metrics = getOutreachThemeMetrics(theme);
  const mapObstacles = _getMapRegionObstacles(input, theme, metrics);
  const slots: TextSlot[] = [
    ...getOutreachMapAndHouseholdSlots({
      input,
      theme,
      metrics,
      mapObstacles,
    }),
    ...getOutreachLedgerSlots(input, theme, mapObstacles),
  ];
  return withStockTextClearance(
    slots,
    getOutreachClearanceRelations(input),
  ).map(_clampClearedSlot);
}
