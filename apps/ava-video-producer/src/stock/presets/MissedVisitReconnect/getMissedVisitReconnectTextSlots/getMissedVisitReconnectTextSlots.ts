import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockTextPaint,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  createMissedVisitNeighbor,
  getMissedVisitSlotDiagnostic,
  getMissedVisitThemeMetrics,
  getMissedVisitTimelineFromTheme,
  type MissedVisitObstacle,
  type MissedVisitSlotDiagnostic,
} from "../MissedVisitReconnectTextGeometry";
import {
  clearMissedVisitObstacleBands,
  doesMissedVisitCategoryContribute,
} from "./clearMissedVisitObstacleBands";
import { getMissedVisitClearanceRelations } from "./getMissedVisitClearanceRelations";
import { getMissedVisitLedgerSlots } from "./getMissedVisitLedgerSlots";
import { getMissedVisitObstacles } from "./getMissedVisitObstacles";
import { getMissedVisitSettingAndCaseSlots } from "./getMissedVisitSettingAndCaseSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../MissedVisitReconnect.schema";

type SlotDiagCheck = Readonly<{
  slot: TextSlot;
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  bands: ReturnType<typeof getStockSlotLineBounds>;
  baseRect: StockTextRectangle;
  allRect: StockTextRectangle;
  obstacles: readonly MissedVisitObstacle[];
}>;

function _getRowMotionKinds(
  slotId: string,
  input: Readonly<Input>,
): Array<"travel" | "entrance"> {
  const match = slotId.match(/^cases\.(\d+)\.label$/);
  const item = match ? input.cases[Number(match[1])] : undefined;
  if (!item) {
    return [];
  }
  return [
    ...(item.outcome === "attended" ? (["travel"] as const) : []),
    ...(item.outcome === "booked" ? (["entrance"] as const) : []),
  ];
}

function _matchesCategory(
  check: SlotDiagCheck,
  predicate: (item: MissedVisitObstacle) => boolean,
): boolean {
  return doesMissedVisitCategoryContribute(
    check.baseRect,
    check.allRect,
    clearMissedVisitObstacleBands(
      check.bands,
      check.baseRect,
      check.obstacles.filter(predicate),
    ),
  );
}

function _getSlotDiagnostic(
  check: SlotDiagCheck,
): MissedVisitSlotDiagnostic | undefined {
  const { slot, input, theme } = check;
  const hasBox =
    theme.semantic.sketch.box.roughness > 0 &&
    _matchesCategory(check, (item) => {
      return item.kind === "box";
    });
  const hasShape =
    theme.semantic.sketch.shape.roughness > 0 &&
    _matchesCategory(check, (item) => {
      return item.kind === "shape";
    });
  const motionKinds = [
    ...new Set<"travel" | "entrance">([
      ..._getRowMotionKinds(slot.slotId, input),
      ...(["travel", "entrance"] as const).filter((kind) => {
        return _matchesCategory(check, (item) => {
          return item.motion === kind;
        });
      }),
    ]),
  ];
  return getMissedVisitSlotDiagnostic({
    theme,
    boxNeighbor: hasBox
      ? createMissedVisitNeighbor(slot.slotId, "sketch.box")
      : undefined,
    shapeNeighbor: hasShape
      ? createMissedVisitNeighbor(slot.slotId, "sketch.shape")
      : undefined,
    motionKinds,
    motionNeighbor:
      motionKinds.length > 0
        ? createMissedVisitNeighbor(
            slot.slotId,
            `motion.${motionKinds[0]}.easing`,
          )
        : undefined,
  });
}

function _clearOneSlot(
  slot: TextSlot,
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  obstacles: readonly MissedVisitObstacle[],
): TextSlot {
  const baseRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  if (slot.text.trim().length === 0) {
    return {
      ...slot,
      availableBounds: getIntersectedStockBounds(baseRect, baseRect),
    };
  }
  const paint =
    slot.policy === "single-line" ? getStockTextPaint(slot) : undefined;
  const bands =
    slot.policy === "single-line"
      ? paint
        ? [paint]
        : []
      : getStockSlotLineBounds(slot);
  const allRect = clearMissedVisitObstacleBands(bands, baseRect, obstacles);
  return {
    ...slot,
    availableBounds: getIntersectedStockBounds(allRect, allRect),
    ..._getSlotDiagnostic({
      slot,
      input,
      theme,
      bands,
      baseRect,
      allRect,
      obstacles,
    }),
  };
}

/**
 * Declares every setting, case row, conditional outcome ledger, and bottom
 * total text slot for `missed-visit-reconnect`.
 */
export function getMissedVisitReconnectTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const metrics = getMissedVisitThemeMetrics(theme);
  const timeline = getMissedVisitTimelineFromTheme(input, theme);
  const obstacles = getMissedVisitObstacles(input, metrics, timeline);
  const baseSlots: TextSlot[] = [
    ...getMissedVisitSettingAndCaseSlots(input, theme),
    ...getMissedVisitLedgerSlots(input, theme),
  ];
  return withStockTextClearance(
    baseSlots,
    getMissedVisitClearanceRelations(input),
  ).map((slot) => {
    return _clearOneSlot(slot, input, theme, obstacles);
  });
}
