import { propEq } from "@avandar/utils";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  createOutreachNeighbor,
  getOutreachHouseInnerBounds,
  getOutreachHouseholdMaxStrokeHalf,
  getOutreachHouseholdPoint,
  getOutreachSlotDiagnostic,
  getOutreachThemeMetrics,
  type OutreachObstacle,
  type OutreachSlotDiagnostic,
  type OutreachThemeMetrics,
} from "../OutreachHouseholdRevisitsTextGeometry";
import {
  clearOutreachObstacleBands,
  doesOutreachCategoryContribute,
} from "./clearOutreachObstacleBands";
import { getOutreachClearanceRelations } from "./getOutreachClearanceRelations";
import { getOutreachLedgerSlots } from "./getOutreachLedgerSlots";
import { getOutreachMapAndHouseholdSlots } from "./getOutreachMapAndHouseholdSlots";
import {
  getOutreachObstacles,
  type OutreachObstacleSets,
} from "./getOutreachObstacles";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../OutreachHouseholdRevisits.schema";

function _getSlotDiagnostic(
  slotId: string,
  theme: ResolvedVideoTheme,
  bands: ReturnType<typeof getStockSlotLineBounds>,
  baseRect: Readonly<StockTextRectangle>,
  allRect: Readonly<StockTextRectangle>,
  obstacles: readonly OutreachObstacle[],
): OutreachSlotDiagnostic | undefined {
  const hasShape =
    theme.semantic.sketch.shape.roughness > 0 &&
    doesOutreachCategoryContribute(
      baseRect,
      allRect,
      clearOutreachObstacleBands(
        bands,
        baseRect,
        obstacles.filter((item) => {
          return item.kind === "shape";
        }),
      ),
    );
  const hasTravel = doesOutreachCategoryContribute(
    baseRect,
    allRect,
    clearOutreachObstacleBands(
      bands,
      baseRect,
      obstacles.filter(propEq("motion", "travel")),
    ),
  );
  return getOutreachSlotDiagnostic({
    theme,
    shapeNeighbor: hasShape
      ? createOutreachNeighbor(slotId, "sketch.shape")
      : undefined,
    motionNeighbor: hasTravel
      ? createOutreachNeighbor("worker.travel", "motion.travel.easing")
      : undefined,
  });
}

function _getMapIndexInnerBase(
  slot: Readonly<WrappedTextSlot>,
  index: number,
  input: Readonly<Input>,
  metrics: Readonly<OutreachThemeMetrics>,
): StockTextRectangle {
  const household = input.households[index];
  const point = getOutreachHouseholdPoint(household);
  const strokeHalf = getOutreachHouseholdMaxStrokeHalf(
    input,
    household.id,
    metrics,
  );
  const hasStamps =
    input.showVisitStamps &&
    input.visits.some((visit) => {
      return visit.householdId === household.id;
    });
  const inner = getOutreachHouseInnerBounds(point, strokeHalf, slot, hasStamps);
  return getIntersectedStockBounds(
    slot.availableBounds ?? STOCK_TEXT_CANVAS,
    inner,
  );
}

function _clearMapIndexSlot(
  slot: Readonly<WrappedTextSlot>,
  index: number,
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: Readonly<OutreachThemeMetrics>,
  obstacleSets: OutreachObstacleSets,
): WrappedTextSlot {
  const innerBase = _getMapIndexInnerBase(slot, index, input, metrics);
  const bands = getStockSlotLineBounds(slot);
  const mapIndexObstacles = [
    ...obstacleSets.worker,
    ...obstacleSets.leadersByHousehold.slice(index + 1).flat(),
  ];
  const allRect = clearOutreachObstacleBands(
    bands,
    innerBase,
    mapIndexObstacles,
  );
  const hasTravel = doesOutreachCategoryContribute(
    innerBase,
    allRect,
    clearOutreachObstacleBands(bands, innerBase, obstacleSets.worker),
  );
  return {
    ...slot,
    availableBounds: getIntersectedStockBounds(allRect, allRect),
    ...getOutreachSlotDiagnostic({
      theme,
      shapeNeighbor: createOutreachNeighbor(
        `households.${index}.outline`,
        "sketch.shape",
      ),
      motionNeighbor: hasTravel
        ? createOutreachNeighbor("worker.travel", "motion.travel.easing")
        : undefined,
    }),
  };
}

function _clampEmptySlot(slot: TextSlot): TextSlot {
  if (!slot.availableBounds) {
    return slot;
  }
  return {
    ...slot,
    availableBounds: getIntersectedStockBounds(
      slot.availableBounds,
      slot.availableBounds,
    ),
  };
}

function _clearOneSlot(
  slot: TextSlot,
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: Readonly<OutreachThemeMetrics>,
  obstacleSets: OutreachObstacleSets,
): TextSlot {
  if (slot.policy === "single-line" || slot.text.trim().length === 0) {
    return _clampEmptySlot(slot);
  }
  const mapMatch = slot.slotId.match(/^households\.(\d+)\.mapIndex$/);
  if (mapMatch) {
    return _clearMapIndexSlot(
      slot,
      Number(mapMatch[1]),
      input,
      theme,
      metrics,
      obstacleSets,
    );
  }
  const isListIndex = /^households\.\d+\.listIndex$/.test(slot.slotId);
  const obstacles = isListIndex
    ? obstacleSets.withoutTicks
    : obstacleSets.withTicks;
  const baseRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  const bands = getStockSlotLineBounds(slot);
  const allRect = clearOutreachObstacleBands(bands, baseRect, obstacles);
  return {
    ...slot,
    availableBounds: getIntersectedStockBounds(allRect, allRect),
    ..._getSlotDiagnostic(
      slot.slotId,
      theme,
      bands,
      baseRect,
      allRect,
      obstacles,
    ),
  };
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
  const obstacleSets = getOutreachObstacles(input, theme, metrics);
  const baseSlots: TextSlot[] = [
    ...getOutreachMapAndHouseholdSlots(input, theme),
    ...getOutreachLedgerSlots(input, theme),
  ];
  return withStockTextClearance(
    baseSlots,
    getOutreachClearanceRelations(input),
  ).map((slot) => {
    return _clearOneSlot(slot, input, theme, metrics, obstacleSets);
  });
}
