import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import {
  getStockSlotLineBounds,
  type StockSlotLineBox,
} from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  createStormwaterNeighbor,
  getStormwaterSlotDiagnostic,
  getStormwaterThemeMetrics,
  getStormwaterTimelineFromTheme,
  getStormwaterVolumes,
  type StormwaterMotionKind,
  type StormwaterSlotDiagnostic,
} from "../StormwaterStorageSpillTextGeometry";
import {
  clearStormwaterObstacleBands,
  doesStormwaterCategoryContribute,
  doesStormwaterMotionStrictlyTighten,
  type StormwaterObstacle,
} from "./clearStormwaterObstacleBands";
import {
  getStormwaterBaseSlots,
  type StormwaterBaseSlotEntry,
  type StormwaterKeyBadge,
} from "./getStormwaterBaseSlots";
import { getStormwaterClearanceRelations } from "./getStormwaterClearanceRelations";
import { getStormwaterObstaclesForPoses } from "./getStormwaterObstaclesForPoses";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../StormwaterStorageSpill.schema";

type ClearContext = Readonly<{
  theme: ResolvedVideoTheme;
  allObstacles: readonly StormwaterObstacle[];
  balanceObstacles: readonly StormwaterObstacle[];
  metaById: ReadonlyMap<string, Omit<StormwaterBaseSlotEntry, "slot">>;
}>;

const STORMWATER_MOTION_KINDS: readonly StormwaterMotionKind[] = [
  "reveal",
  "travel",
];

function _getCircleBounds(
  slot: Readonly<WrappedTextSlot>,
  badge: Readonly<StormwaterKeyBadge>,
): StockTextRectangle {
  const diameter = badge.radius * 2;
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: diameter,
    height: diameter,
    radius: badge.radius,
    stroke: 0,
    top: badge.cy - badge.radius,
  });
  return {
    x: badge.cx - badge.radius + inset,
    y: badge.cy - badge.radius,
    width: Math.max(0.01, diameter - inset * 2),
    height: diameter,
  };
}

function _getTighteningMotionKinds(
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  allRect: Readonly<StockTextRectangle>,
  obstacles: readonly StormwaterObstacle[],
): StormwaterMotionKind[] {
  return STORMWATER_MOTION_KINDS.filter((kind) => {
    const withoutKind = clearStormwaterObstacleBands(
      bands,
      baseRect,
      obstacles.filter((obstacle) => {
        return !obstacle.motions.some((motionKind) => {
          return motionKind === kind;
        });
      }),
    );
    return doesStormwaterMotionStrictlyTighten(withoutKind, allRect);
  });
}

function _getDifferentialDiagnostic(
  slot: Readonly<WrappedTextSlot>,
  theme: ResolvedVideoTheme,
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  allRect: Readonly<StockTextRectangle>,
  obstacles: readonly StormwaterObstacle[],
): StormwaterSlotDiagnostic | undefined {
  const shapeRect = clearStormwaterObstacleBands(
    bands,
    baseRect,
    obstacles.filter((obstacle) => {
      return obstacle.kind === "shape";
    }),
  );
  const motionKinds = _getTighteningMotionKinds(
    bands,
    baseRect,
    allRect,
    obstacles,
  );
  return getStormwaterSlotDiagnostic({
    theme,
    shapeNeighbor: doesStormwaterCategoryContribute(
      baseRect,
      allRect,
      shapeRect,
    )
      ? createStormwaterNeighbor(slot.slotId, "sketch.shape")
      : undefined,
    motionKinds,
    motionNeighbor:
      motionKinds.length > 0
        ? createStormwaterNeighbor(
            slot.slotId,
            `motion.${motionKinds[0]}.easing`,
          )
        : undefined,
  });
}

function _clearStormwaterSlot(
  slot: Readonly<WrappedTextSlot>,
  context: Readonly<ClearContext>,
): WrappedTextSlot {
  const meta = context.metaById.get(slot.slotId);
  const initialRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  const baseRect = meta?.badge
    ? getIntersectedStockBounds(initialRect, _getCircleBounds(slot, meta.badge))
    : initialRect;
  if (slot.text.trim().length === 0) {
    return {
      ...slot,
      availableBounds: getIntersectedStockBounds(baseRect, baseRect),
    };
  }
  const sourceObstacles = meta?.isBalance
    ? context.balanceObstacles
    : context.allObstacles;
  const relevantObstacles = sourceObstacles.filter((obstacle) => {
    return obstacle.ownerSlotId !== slot.slotId;
  });
  const bands = getStockSlotLineBounds(slot);
  const allRect = clearStormwaterObstacleBands(
    bands,
    baseRect,
    relevantObstacles,
  );
  const diagnostic = _getDifferentialDiagnostic(
    slot,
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
 * Declares header, capacity, numbered key, destination, conditional balance,
 * and disclaimer text slots for `stormwater-storage-spill` with post-clearance
 * obstacles and symmetric transitive neighbor bounds.
 */
export function getStormwaterStorageSpillTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const volumes = getStormwaterVolumes(input);
  const metrics = getStormwaterThemeMetrics(theme);
  const timeline = getStormwaterTimelineFromTheme(input, theme);
  const entries = getStormwaterBaseSlots({ input, theme, volumes });
  const context: ClearContext = {
    theme,
    allObstacles: getStormwaterObstaclesForPoses({
      input,
      volumes,
      poses: timeline,
      metrics,
    }),
    balanceObstacles: getStormwaterObstaclesForPoses({
      input,
      volumes,
      poses: timeline.filter((pose) => {
        return pose.balanceVisible;
      }),
      metrics,
    }),
    metaById: new Map(
      entries.map(({ slot, badge, isBalance }) => {
        return [slot.slotId, { badge, isBalance }];
      }),
    ),
  };
  return withStockTextClearance(
    entries.map((entry) => {
      return entry.slot;
    }),
    getStormwaterClearanceRelations(input),
  ).map((slot) => {
    return _clearStormwaterSlot(slot as WrappedTextSlot, context);
  });
}
