import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import {
  getStockSlotLineBounds,
  type StockSlotLineBox,
} from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  REHEARSAL_REFERENCE_LEARNER_X,
  REHEARSAL_UNIT_HALF_STROKE,
  SCHOOL_REHEARSAL_ITEM,
  createRehearsalNeighbor,
  getRehearsalSlotDiagnostic,
  type RehearsalFramePose,
  type RehearsalSlotDiagnostic,
  type RehearsalThemeMetrics,
} from "../SchoolTransitionRehearsalTextGeometry";
import {
  clearRehearsalObstacleBands,
  doesRehearsalCategoryContribute,
  doesRehearsalMotionStrictlyTighten,
  type RehearsalObstacle,
} from "./clearRehearsalObstacleBands";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../SchoolTransitionRehearsal.schema";

/** Context shared when clearing moving practice-strip action label slots. */
export type StripClearContext = {
  theme: ResolvedVideoTheme;
  timeline: readonly RehearsalFramePose[];
  metrics: Readonly<RehearsalThemeMetrics>;
  foregroundObstacles: readonly RehearsalObstacle[];
};

const UNIT = REHEARSAL_UNIT_HALF_STROKE;
const STRIP_LEFT = REHEARSAL_REFERENCE_LEARNER_X - 160;
const STRIP_RIGHT = REHEARSAL_REFERENCE_LEARNER_X + 160;

function _intersectCanvasPoses(
  initial: Readonly<StockTextRectangle>,
  timeline: readonly RehearsalFramePose[],
): StockTextRectangle {
  return timeline.reduce<StockTextRectangle>((current, pose) => {
    const deltaX = pose.learnerX - REHEARSAL_REFERENCE_LEARNER_X;
    return getIntersectedStockBounds(current, {
      x: STOCK_TEXT_CANVAS.x - deltaX,
      y: STOCK_TEXT_CANVAS.y,
      width: STOCK_TEXT_CANVAS.width,
      height: STOCK_TEXT_CANVAS.height,
    });
  }, initial);
}

function _createStripWallObstacles(inset: number): RehearsalObstacle[] {
  const verticalWalls: ReadonlyArray<readonly [number, number]> = [
    [STRIP_LEFT - UNIT, STRIP_LEFT + UNIT + inset],
    [STRIP_RIGHT - UNIT - inset, STRIP_RIGHT + UNIT],
  ];
  const horizontalWalls: ReadonlyArray<readonly [number, number]> = [
    [430 - UNIT, 430 + UNIT],
    [530 - UNIT, 530 + UNIT],
  ];
  return [
    ...verticalWalls.map(([xMin, xMax]): RehearsalObstacle => {
      return {
        shape: "box",
        box: { xMin, xMax, yMin: 430 - UNIT, yMax: 530 + UNIT },
        kind: "box",
        motions: [],
      };
    }),
    ...horizontalWalls.map(([yMin, yMax]): RehearsalObstacle => {
      return {
        shape: "box",
        box: { xMin: STRIP_LEFT - UNIT, xMax: STRIP_RIGHT + UNIT, yMin, yMax },
        kind: "box",
        motions: [],
      };
    }),
  ];
}

function _createStripContainerObstacles(
  slot: Readonly<WrappedTextSlot>,
  metrics: Readonly<RehearsalThemeMetrics>,
): RehearsalObstacle[] {
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: 320,
    height: 100,
    radius: metrics.stripCornerRadius,
    stroke: UNIT,
    top: 430,
  });
  return [
    ..._createStripWallObstacles(inset),
    {
      shape: "box",
      box: {
        xMin: REHEARSAL_REFERENCE_LEARNER_X - UNIT,
        xMax: REHEARSAL_REFERENCE_LEARNER_X + UNIT,
        yMin: 436,
        yMax: 520,
      },
      kind: "shape",
      motions: [],
    },
  ];
}

function _filterStripObstacles(
  obstacles: readonly RehearsalObstacle[],
  kind: "box" | "shape",
): RehearsalObstacle[] {
  return obstacles.filter((obstacle) => {
    return obstacle.kind === kind;
  });
}

type StripDiagnosticOptions = Readonly<{
  slot: Readonly<WrappedTextSlot>;
  theme: ResolvedVideoTheme;
  bands: readonly StockSlotLineBox[];
  baseRect: Readonly<StockTextRectangle>;
  poseCanvasBase: Readonly<StockTextRectangle>;
  allRect: Readonly<StockTextRectangle>;
  allObstacles: readonly RehearsalObstacle[];
}>;

function _getStripCategoryNeighbor(
  options: StripDiagnosticOptions,
  kind: "box" | "shape",
): ReturnType<typeof createRehearsalNeighbor> | undefined {
  const rect = clearRehearsalObstacleBands(
    options.bands,
    options.poseCanvasBase,
    _filterStripObstacles(options.allObstacles, kind),
  );
  return doesRehearsalCategoryContribute(
    options.poseCanvasBase,
    options.allRect,
    rect,
  )
    ? createRehearsalNeighbor(options.slot.slotId, `sketch.${kind}`)
    : undefined;
}

function _getStripSlotDiagnostic(
  options: StripDiagnosticOptions,
): RehearsalSlotDiagnostic | undefined {
  const withoutTravel = clearRehearsalObstacleBands(
    options.bands,
    options.baseRect,
    options.allObstacles.filter((obstacle) => {
      return obstacle.motions.length === 0;
    }),
  );
  const hasTravel = doesRehearsalMotionStrictlyTighten(
    withoutTravel,
    options.allRect,
  );
  return getRehearsalSlotDiagnostic({
    theme: options.theme,
    boxNeighbor: _getStripCategoryNeighbor(options, "box"),
    shapeNeighbor: _getStripCategoryNeighbor(options, "shape"),
    motionKinds: hasTravel ? ["travel"] : [],
    motionNeighbor: hasTravel
      ? createRehearsalNeighbor(options.slot.slotId, "motion.travel.easing")
      : undefined,
  });
}

/** Declares base practice-strip action label slots before clearance. */
export function getRehearsalPracticeStripBaseSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  if (!input.showPracticeStrip) {
    return [];
  }
  return input.stops.map((stop, index) => {
    return getStockLabelSlot(
      theme,
      SCHOOL_REHEARSAL_ITEM,
      ["stops", index, "actionLabel"],
      stop.actionLabel,
      REHEARSAL_REFERENCE_LEARNER_X - 150 + index * 160,
      450,
      140,
      12,
      5,
    );
  });
}

/**
 * Clears one moving practice-strip action label slot post-clearance against
 * container walls, rounded corner insets, divider, and shifted guides.
 */
export function clearRehearsalPracticeStripSlot(
  slot: Readonly<WrappedTextSlot>,
  context: Readonly<StripClearContext>,
): WrappedTextSlot {
  const baseRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  const poseCanvasBase = _intersectCanvasPoses(baseRect, context.timeline);
  if (slot.text.trim().length === 0) {
    return {
      ...slot,
      availableBounds: getIntersectedStockBounds(
        poseCanvasBase,
        poseCanvasBase,
      ),
    };
  }
  const bands = getStockSlotLineBounds(slot);
  const allObstacles = [
    ..._createStripContainerObstacles(slot, context.metrics),
    ...context.foregroundObstacles,
  ];
  const allRect = clearRehearsalObstacleBands(
    bands,
    poseCanvasBase,
    allObstacles,
  );
  const diagnostic = _getStripSlotDiagnostic({
    slot,
    theme: context.theme,
    bands,
    baseRect,
    poseCanvasBase,
    allRect,
    allObstacles,
  });
  return {
    ...slot,
    availableBounds: getIntersectedStockBounds(allRect, allRect),
    ...(diagnostic ?? {}),
  };
}
