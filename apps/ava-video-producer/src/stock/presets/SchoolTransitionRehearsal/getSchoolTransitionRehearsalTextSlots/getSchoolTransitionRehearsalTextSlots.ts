import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  getStockSlotLineBounds,
  type StockSlotLineBox,
} from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  SCHOOL_REHEARSAL_ITEM,
  createRehearsalNeighbor,
  getRehearsalSlotDiagnostic,
  getRehearsalThemeMetrics,
  getRehearsalTimelineFromTheme,
  type RehearsalMotionKind,
  type RehearsalSlotDiagnostic,
} from "../SchoolTransitionRehearsalTextGeometry";
import {
  clearRehearsalObstacleBands,
  doesRehearsalCategoryContribute,
  doesRehearsalMotionStrictlyTighten,
  type RehearsalObstacle,
} from "./clearRehearsalObstacleBands";
import { getRehearsalClearanceRelations } from "./getRehearsalClearanceRelations";
import {
  getRehearsalSceneObstacleBoxes,
  getRehearsalStripForegroundObstacles,
} from "./getRehearsalObstacleHelpers";
import {
  clearRehearsalPracticeStripSlot,
  getRehearsalPracticeStripBaseSlots,
  type StripClearContext,
} from "./getRehearsalPracticeStripSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../SchoolTransitionRehearsal.schema";

type StaticSlotTuple = readonly [
  ReadonlyArray<string | number>,
  string,
  number,
  number,
  number,
  FitTextSize,
  number,
];

const REHEARSAL_MOTION_KINDS: readonly RehearsalMotionKind[] = [
  "travel",
  "entrance",
  "exit",
];

const ACTION_SLOT_IDS = new Set(["stops.0.actionLabel", "stops.1.actionLabel"]);

function _getStaticBaseSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  const rows: readonly StaticSlotTuple[] = [
    [["labels", "example"], input.labels.example, 48, 40, 864, 16, 2],
    [["labels", "setting"], input.labels.setting, 48, 80, 410, 16, 3],
    [["labels", "practice"], input.labels.practice, 505, 80, 410, 16, 3],
    [["labels", "choice"], input.labels.choice, 48, 145, 864, 16, 2],
    [["stops", 0, "label"], input.stops[0].label, 290, 190, 290, 14, 3],
    [["stops", 1, "label"], input.stops[1].label, 650, 190, 260, 14, 3],
    [["people", "learner"], input.people.learner, 48, 549, 390, 14, 3],
    [["people", "companion"], input.people.companion, 515, 549, 390, 14, 3],
  ];
  return rows.map(([path, text, x, y, width, size, maxLines]) => {
    return getStockLabelSlot(
      theme,
      SCHOOL_REHEARSAL_ITEM,
      path,
      text,
      x,
      y,
      width,
      size,
      maxLines,
    );
  });
}

function _getTighteningMotionKinds(
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  allRect: Readonly<StockTextRectangle>,
  obstacles: readonly RehearsalObstacle[],
): RehearsalMotionKind[] {
  return REHEARSAL_MOTION_KINDS.filter((kind) => {
    const withoutKind = clearRehearsalObstacleBands(
      bands,
      baseRect,
      obstacles.filter((obstacle) => {
        return !obstacle.motions.some((motionKind) => {
          return motionKind === kind;
        });
      }),
    );
    return doesRehearsalMotionStrictlyTighten(withoutKind, allRect);
  });
}

function _getStaticSlotDiagnostic(
  slot: Readonly<WrappedTextSlot>,
  theme: ResolvedVideoTheme,
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  allRect: Readonly<StockTextRectangle>,
  obstacles: readonly RehearsalObstacle[],
): RehearsalSlotDiagnostic | undefined {
  const byKind = (kind: "box" | "shape") => {
    return obstacles.filter((obstacle) => {
      return obstacle.kind === kind;
    });
  };
  const boxRect = clearRehearsalObstacleBands(bands, baseRect, byKind("box"));
  const shapeRect = clearRehearsalObstacleBands(
    bands,
    baseRect,
    byKind("shape"),
  );
  const motionKinds = _getTighteningMotionKinds(
    bands,
    baseRect,
    allRect,
    obstacles,
  );
  return getRehearsalSlotDiagnostic({
    theme,
    boxNeighbor: doesRehearsalCategoryContribute(baseRect, allRect, boxRect)
      ? createRehearsalNeighbor(slot.slotId, "sketch.box")
      : undefined,
    shapeNeighbor: doesRehearsalCategoryContribute(baseRect, allRect, shapeRect)
      ? createRehearsalNeighbor(slot.slotId, "sketch.shape")
      : undefined,
    motionKinds,
    motionNeighbor:
      motionKinds.length > 0
        ? createRehearsalNeighbor(
            slot.slotId,
            `motion.${motionKinds[0]}.easing`,
          )
        : undefined,
  });
}

function _clearStaticRehearsalSlot(
  slot: Readonly<WrappedTextSlot>,
  theme: ResolvedVideoTheme,
  obstacles: readonly RehearsalObstacle[],
): WrappedTextSlot {
  const baseRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  if (slot.text.trim().length === 0) {
    return {
      ...slot,
      availableBounds: getIntersectedStockBounds(baseRect, baseRect),
    };
  }
  const bands = getStockSlotLineBounds(slot);
  const allRect = clearRehearsalObstacleBands(bands, baseRect, obstacles);
  const diagnostic = _getStaticSlotDiagnostic(
    slot,
    theme,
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

/**
 * Declares header, stop, people, and optional moving practice-strip text slots
 * for `school-transition-rehearsal` with post-clearance obstacles and
 * symmetric transitive neighbor bounds.
 */
export function getSchoolTransitionRehearsalTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const timeline = getRehearsalTimelineFromTheme(input, theme);
  const metrics = getRehearsalThemeMetrics(theme);
  const sceneObstacles = getRehearsalSceneObstacleBoxes({
    input,
    timeline,
    metrics,
  });
  const stripContext: StripClearContext = {
    theme,
    timeline,
    metrics,
    foregroundObstacles: getRehearsalStripForegroundObstacles(timeline),
  };
  const baseSlots = [
    ..._getStaticBaseSlots(input, theme),
    ...getRehearsalPracticeStripBaseSlots(input, theme),
  ];
  return withStockTextClearance(
    baseSlots,
    getRehearsalClearanceRelations(input),
  ).map((slot) => {
    return ACTION_SLOT_IDS.has(slot.slotId)
      ? clearRehearsalPracticeStripSlot(slot as WrappedTextSlot, stripContext)
      : _clearStaticRehearsalSlot(
          slot as WrappedTextSlot,
          theme,
          sceneObstacles,
        );
  });
}
