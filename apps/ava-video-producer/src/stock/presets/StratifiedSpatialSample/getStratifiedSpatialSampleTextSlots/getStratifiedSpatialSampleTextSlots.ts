import { prop } from "@avandar/utils";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import {
  getStockSlotLineBounds,
  type StockSlotLineBox,
} from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockTextPaint,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  createStratifiedNeighbor,
  getStratifiedSlotDiagnostic,
  getStratifiedThemeMetrics,
  getStratifiedTimelineFromTheme,
  type StratifiedMotionKind,
  type StratifiedSlotDiagnostic,
} from "../StratifiedSpatialSampleTextGeometry";
import {
  clearStratifiedObstacleBands,
  doesStratifiedCategoryContribute,
  doesStratifiedMotionStrictlyTighten,
  type StratifiedObstacle,
} from "./clearStratifiedObstacleBands";
import {
  getStratifiedBaseSlots,
  type StratifiedBaseSlotEntry,
  type StratifiedKeyBadge,
} from "./getStratifiedBaseSlots";
import { getStratifiedClearanceRelations } from "./getStratifiedClearanceRelations";
import { getStratifiedObstaclesForPoses } from "./getStratifiedObstaclesForPoses";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../StratifiedSpatialSample.schema";

type ClearContext = Readonly<{
  theme: ResolvedVideoTheme;
  allObstacles: readonly StratifiedObstacle[];
  metaById: ReadonlyMap<string, Omit<StratifiedBaseSlotEntry, "slot">>;
}>;

function _isBlankSlot(slot: Readonly<TextSlot>): boolean {
  const texts = [slot.text, ...(slot.envelopeTexts ?? [])];
  return texts.every((text) => {
    return text.trim().length === 0;
  });
}

function _getSlotBands(slot: Readonly<TextSlot>): StockSlotLineBox[] {
  if (slot.policy === "single-line") {
    const paint = getStockTextPaint(slot);
    return paint ? [paint] : [];
  }
  return getStockSlotLineBounds(slot);
}

function _getStrokedCircleBounds(
  slot: Readonly<TextSlot>,
  badge: Readonly<StratifiedKeyBadge>,
): StockTextRectangle {
  const diameter = badge.radius * 2;
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: diameter,
    height: diameter,
    radius: badge.radius,
    stroke: badge.stroke,
    top: badge.cy - badge.radius,
  });
  return {
    x: badge.cx - badge.radius + badge.stroke + inset,
    y: badge.cy - badge.radius + badge.stroke,
    width: Math.max(0.01, diameter - badge.stroke * 2 - inset * 2),
    height: Math.max(0.01, diameter - badge.stroke * 2),
  };
}

function _getMotionKinds(
  meta: Readonly<Omit<StratifiedBaseSlotEntry, "slot">> | undefined,
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  allRect: Readonly<StockTextRectangle>,
  obstacles: readonly StratifiedObstacle[],
): StratifiedMotionKind[] {
  const withoutTravel = clearStratifiedObstacleBands(
    bands,
    baseRect,
    obstacles.filter((obstacle) => {
      return obstacle.motions.length === 0;
    }),
  );
  return [
    ...(meta?.usesEntranceCount ? (["entrance"] as const) : []),
    ...(doesStratifiedMotionStrictlyTighten(withoutTravel, allRect)
      ? (["travel"] as const)
      : []),
  ];
}

function _getDifferentialDiagnostic(
  slot: Readonly<TextSlot>,
  meta: Readonly<Omit<StratifiedBaseSlotEntry, "slot">> | undefined,
  theme: ResolvedVideoTheme,
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  allRect: Readonly<StockTextRectangle>,
  obstacles: readonly StratifiedObstacle[],
): StratifiedSlotDiagnostic | undefined {
  const shapeRect = clearStratifiedObstacleBands(
    bands,
    baseRect,
    obstacles.filter((obstacle) => {
      return obstacle.kind === "shape";
    }),
  );
  const shapeContributes =
    Boolean(meta?.badge) ||
    doesStratifiedCategoryContribute(baseRect, allRect, shapeRect);
  const motionKinds = _getMotionKinds(
    meta,
    bands,
    baseRect,
    allRect,
    obstacles,
  );
  return getStratifiedSlotDiagnostic({
    theme,
    shapeNeighbor: shapeContributes
      ? createStratifiedNeighbor(slot.slotId, "sketch.shape")
      : undefined,
    motionKinds,
    motionNeighbor:
      motionKinds.length > 0
        ? createStratifiedNeighbor(
            slot.slotId,
            `motion.${motionKinds[0]}.easing`,
          )
        : undefined,
    questionRole: meta?.isQuestionRole
      ? theme.semantic.text.graphic.question
      : undefined,
  });
}

function _clearStratifiedSlot(
  slot: Readonly<TextSlot>,
  context: Readonly<ClearContext>,
): TextSlot {
  const meta = context.metaById.get(slot.slotId);
  const initialRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  const baseRect = meta?.badge
    ? getIntersectedStockBounds(
        initialRect,
        _getStrokedCircleBounds(slot, meta.badge),
      )
    : initialRect;
  if (_isBlankSlot(slot)) {
    return {
      ...slot,
      availableBounds: getIntersectedStockBounds(baseRect, baseRect),
    };
  }
  const relevantObstacles = context.allObstacles.filter((obstacle) => {
    return obstacle.ownerSlotId !== slot.slotId;
  });
  const bands = _getSlotBands(slot);
  const allRect = clearStratifiedObstacleBands(
    bands,
    baseRect,
    relevantObstacles,
  );
  const diagnostic = _getDifferentialDiagnostic(
    slot,
    meta,
    context.theme,
    bands,
    baseRect,
    allRect,
    relevantObstacles,
  );
  return {
    ...slot,
    availableBounds: getIntersectedStockBounds(allRect, allRect),
    ...(diagnostic ?? {}),
  };
}

/**
 * Declares context, stratum, callout, site key, conditional site label,
 * summary, animated count, and unit slots for `stratified-spatial-sample` with
 * post-clearance obstacles and symmetric transitive neighbor bounds.
 */
export function getStratifiedSpatialSampleTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const metrics = getStratifiedThemeMetrics(theme);
  const allObstacles = getStratifiedObstaclesForPoses({
    input,
    poses: getStratifiedTimelineFromTheme(input, theme),
    metrics,
  });
  const entries = getStratifiedBaseSlots(input, theme);
  const context: ClearContext = {
    theme,
    allObstacles,
    metaById: new Map(
      entries.map(({ slot, badge, isQuestionRole, usesEntranceCount }) => {
        return [slot.slotId, { badge, isQuestionRole, usesEntranceCount }];
      }),
    ),
  };
  return withStockTextClearance(
    entries.map(prop("slot")),
    getStratifiedClearanceRelations(input),
  ).map((slot) => {
    return _clearStratifiedSlot(slot, context);
  });
}
