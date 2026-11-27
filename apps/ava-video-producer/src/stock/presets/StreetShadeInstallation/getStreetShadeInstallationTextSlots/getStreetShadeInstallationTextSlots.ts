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
  createShadeNeighbor,
  getShadeInstallationAnchors,
  getShadeSlotDiagnostic,
  getShadeThemeMetrics,
  getShadeTimelineFromTheme,
  type ShadeMotionKind,
  type ShadeSlotDiagnostic,
} from "../StreetShadeInstallationTextGeometry";
import {
  clearShadeObstacleBands,
  doesShadeCategoryContribute,
  doesShadeMotionStrictlyTighten,
  type ShadeObstacle,
} from "./clearShadeObstacleBands";
import { getShadeBaseSlots } from "./getShadeBaseSlots";
import { getShadeClearanceRelations } from "./getShadeClearanceRelations";
import { getShadeObstaclesForPoses } from "./getShadeObstaclesForPoses";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../StreetShadeInstallation.schema";

type ClearContext = Readonly<{
  theme: ResolvedVideoTheme;
  allObstacles: readonly ShadeObstacle[];
  balanceObstacles: readonly ShadeObstacle[];
  balanceSlotIds: ReadonlySet<string>;
}>;

function _getCategoryRect(
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly ShadeObstacle[],
  kind: "box" | "shape",
): StockTextRectangle {
  return clearShadeObstacleBands(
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
  obstacles: readonly ShadeObstacle[],
): ShadeSlotDiagnostic | undefined {
  const boxRect = _getCategoryRect(bands, baseRect, obstacles, "box");
  const shapeRect = _getCategoryRect(bands, baseRect, obstacles, "shape");
  const withoutTravel = clearShadeObstacleBands(
    bands,
    baseRect,
    obstacles.filter((obstacle) => {
      return obstacle.motions.length === 0;
    }),
  );
  const motionKinds: ShadeMotionKind[] = doesShadeMotionStrictlyTighten(
    withoutTravel,
    allRect,
  )
    ? ["travel"]
    : [];
  return getShadeSlotDiagnostic({
    theme,
    boxNeighbor: doesShadeCategoryContribute(baseRect, allRect, boxRect)
      ? createShadeNeighbor(slot.slotId, "sketch.box")
      : undefined,
    shapeNeighbor: doesShadeCategoryContribute(baseRect, allRect, shapeRect)
      ? createShadeNeighbor(slot.slotId, "sketch.shape")
      : undefined,
    motionKinds,
    motionNeighbor:
      motionKinds.length > 0
        ? createShadeNeighbor(slot.slotId, "motion.travel.easing")
        : undefined,
  });
}

function _clearShadeSlot(
  slot: Readonly<WrappedTextSlot>,
  context: Readonly<ClearContext>,
): WrappedTextSlot {
  const baseRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  if (slot.text.trim().length === 0) {
    return {
      ...slot,
      availableBounds: getIntersectedStockBounds(baseRect, baseRect),
    };
  }
  const obstacles = context.balanceSlotIds.has(slot.slotId)
    ? context.balanceObstacles
    : context.allObstacles;
  const bands = getStockSlotLineBounds(slot);
  const allRect = clearShadeObstacleBands(bands, baseRect, obstacles);
  const diagnostic = _getDifferentialDiagnostic(
    slot,
    context.theme,
    bands,
    baseRect,
    allRect,
    obstacles,
  );
  return {
    ...slot,
    availableBounds: getIntersectedStockBounds(allRect, allRect),
    ...(diagnostic ?? {}),
  };
}

function _createShadeClearContext(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  balanceSlotIds: ReadonlySet<string>,
): ClearContext {
  const anchors = getShadeInstallationAnchors(input);
  const metrics = getShadeThemeMetrics(theme);
  const timeline = getShadeTimelineFromTheme(input, theme);
  return {
    theme,
    allObstacles: getShadeObstaclesForPoses({
      input,
      anchors,
      poses: timeline,
      metrics,
    }),
    balanceObstacles: getShadeObstaclesForPoses({
      input,
      anchors,
      poses: timeline.filter((pose) => {
        return pose.balanceVisible;
      }),
      metrics,
    }),
    balanceSlotIds,
  };
}

/**
 * Declares header, zone, installation legend, conditional area balance, and
 * disclaimer text slots for `street-shade-installation` with post-clearance
 * obstacles and symmetric transitive neighbor bounds.
 */
export function getStreetShadeInstallationTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const entries = getShadeBaseSlots(input, theme);
  const balanceSlotIds = new Set(
    entries
      .filter((entry) => {
        return entry.isBalance;
      })
      .map((entry) => {
        return entry.slot.slotId;
      }),
  );
  const context = _createShadeClearContext(input, theme, balanceSlotIds);
  return withStockTextClearance(
    entries.map((entry) => {
      return entry.slot;
    }),
    getShadeClearanceRelations(input),
  ).map((slot) => {
    return _clearShadeSlot(slot as WrappedTextSlot, context);
  });
}
