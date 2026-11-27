import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  getStockSlotLineBounds,
  type StockSlotLineBox,
} from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  createBackfillNeighbor,
  getBackfillSlotDiagnostic,
  getBackfillThemeMetrics,
  getBackfillTimelineFromTheme,
  type BackfillMotionKind,
  type BackfillSlotDiagnostic,
} from "../SurveillanceReportingBackfillTextGeometry";
import {
  clearBackfillObstacleBands,
  doesBackfillCategoryContribute,
  doesBackfillMotionStrictlyTighten,
  type BackfillObstacle,
} from "./clearBackfillObstacleBands";
import { getBackfillClearanceRelations } from "./getBackfillClearanceRelations";
import { getBackfillStaticObstacles } from "./getBackfillObstacles";
import { getBackfillStaticBaseSlots } from "./getBackfillStaticBaseSlots";
import { getBackfillTokenSlots } from "./getBackfillTokenSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../SurveillanceReportingBackfill.schema";

type BackfillClearContext = {
  theme: ResolvedVideoTheme;
  obstacles: readonly BackfillObstacle[];
};

const MOTION_ORDER: readonly BackfillMotionKind[] = ["entrance", "travel"];

function _getCategoryRect(
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly BackfillObstacle[],
  kind: "box" | "shape",
): StockTextRectangle {
  return clearBackfillObstacleBands(
    bands,
    baseRect,
    obstacles.filter((obstacle) => {
      return obstacle.kind === kind;
    }),
  );
}

function _getDifferentialDiagnostic(
  slot: Readonly<WrappedTextSlot>,
  theme: ResolvedVideoTheme,
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  allRect: Readonly<StockTextRectangle>,
  obstacles: readonly BackfillObstacle[],
): BackfillSlotDiagnostic | undefined {
  const boxRect = _getCategoryRect(bands, baseRect, obstacles, "box");
  const shapeRect = _getCategoryRect(bands, baseRect, obstacles, "shape");
  const motionKinds = MOTION_ORDER.filter((motionKind) => {
    const withoutKind = clearBackfillObstacleBands(
      bands,
      baseRect,
      obstacles.filter((obstacle) => {
        return obstacle.motions.every((motion) => {
          return motion !== motionKind;
        });
      }),
    );
    return doesBackfillMotionStrictlyTighten(withoutKind, allRect);
  });
  return getBackfillSlotDiagnostic({
    theme,
    boxNeighbor: doesBackfillCategoryContribute(baseRect, allRect, boxRect)
      ? createBackfillNeighbor(slot.slotId, "sketch.box")
      : undefined,
    shapeNeighbor: doesBackfillCategoryContribute(baseRect, allRect, shapeRect)
      ? createBackfillNeighbor(slot.slotId, "sketch.shape")
      : undefined,
    motionKinds,
    motionNeighbor:
      motionKinds.length > 0
        ? createBackfillNeighbor(slot.slotId, `motion.${motionKinds[0]}.easing`)
        : undefined,
  });
}

function _clearStaticSlot(
  slot: Readonly<WrappedTextSlot>,
  context: Readonly<BackfillClearContext>,
): WrappedTextSlot {
  const baseRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  if (slot.text.trim().length === 0) {
    return {
      ...slot,
      availableBounds: getIntersectedStockBounds(baseRect, baseRect),
    };
  }
  const bands = getStockSlotLineBounds(slot);
  const allRect = clearBackfillObstacleBands(
    bands,
    baseRect,
    context.obstacles,
  );
  const diagnostic = _getDifferentialDiagnostic(
    slot,
    context.theme,
    bands,
    baseRect,
    allRect,
    context.obstacles,
  );
  return {
    ...slot,
    availableBounds: getIntersectedStockBounds(allRect, allRect),
    ...(diagnostic ?? {}),
  };
}

function _getForegroundRecordBoxes(
  slots: readonly WrappedTextSlot[],
): StockObstacleBox[] {
  return slots
    .filter((slot) => {
      return slot.slotId.startsWith("records.");
    })
    .flatMap((slot) => {
      return getStockSlotLineBounds(slot);
    });
}

/**
 * Declares all header, snapshot, legend, event-bin, and receipt-token text
 * slots for `surveillance-reporting-backfill`.
 */
export function getSurveillanceReportingBackfillTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const timeline = getBackfillTimelineFromTheme(input, theme);
  const metrics = getBackfillThemeMetrics(theme);
  const staticBaseSlots = getBackfillStaticBaseSlots(input, theme);
  const clearContext: BackfillClearContext = {
    theme,
    obstacles: getBackfillStaticObstacles(
      input,
      timeline,
      metrics,
      theme.semantic.sketch.box.roughness > 0,
    ),
  };
  const clearedStaticSlots = withStockTextClearance(
    staticBaseSlots,
    getBackfillClearanceRelations(input),
  ).map((slot) => {
    return _clearStaticSlot(slot as WrappedTextSlot, clearContext);
  });
  const tokenSlots = getBackfillTokenSlots({
    theme,
    timeline,
    metrics,
    foregroundRecordBoxes: _getForegroundRecordBoxes(staticBaseSlots),
  });
  return [...clearedStaticSlots, ...tokenSlots];
}
