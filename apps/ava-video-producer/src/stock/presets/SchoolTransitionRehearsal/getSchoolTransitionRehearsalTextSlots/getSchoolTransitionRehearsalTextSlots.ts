import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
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
} from "../SchoolTransitionRehearsalTextGeometry";
import { getRehearsalClearanceRelations } from "./getRehearsalClearanceRelations";
import { getRehearsalSceneObstacleBoxes } from "./getRehearsalObstacleHelpers";
import { getRehearsalPracticeStripSlots } from "./getRehearsalPracticeStripSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../SchoolTransitionRehearsal.schema";

type StaticSlotSpec = Readonly<{
  path: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  size: FitTextSize;
  maxLines: number;
  diagnostic?: ReturnType<typeof getRehearsalSlotDiagnostic>;
}>;

const CANVAS_EDGES = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
} as const;

function _buildStaticSlot(
  theme: ResolvedVideoTheme,
  obstacles: readonly StockObstacleBox[],
  spec: StaticSlotSpec,
): WrappedTextSlot {
  const baseSlot = getStockLabelSlot(
    theme,
    SCHOOL_REHEARSAL_ITEM,
    spec.path,
    spec.text,
    spec.x,
    spec.y,
    spec.width,
    spec.size,
    spec.maxLines,
  );
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: CANVAS_EDGES,
      obstacles,
    }),
    ...spec.diagnostic,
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

function _getTopHeaderSpecs(input: Readonly<Input>): StaticSlotSpec[] {
  return [
    {
      path: ["labels", "example"],
      text: input.labels.example,
      x: 48,
      y: 40,
      width: 864,
      size: 16,
      maxLines: 2,
    },
    {
      path: ["labels", "setting"],
      text: input.labels.setting,
      x: 48,
      y: 80,
      width: 410,
      size: 16,
      maxLines: 3,
    },
    {
      path: ["labels", "practice"],
      text: input.labels.practice,
      x: 505,
      y: 80,
      width: 410,
      size: 16,
      maxLines: 3,
    },
  ];
}

function _getChoiceSpec(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): StaticSlotSpec {
  return {
    path: ["labels", "choice"],
    text: input.labels.choice,
    x: 48,
    y: 145,
    width: 864,
    size: 16,
    maxLines: 2,
    diagnostic: getRehearsalSlotDiagnostic({
      theme,
      shapeNeighbor: createRehearsalNeighbor("interior.walls", "sketch.shape"),
      motionKinds: ["entrance", "exit"],
      motionNeighbor: createRehearsalNeighbor(
        "locker.hand",
        "motion.entrance.easing",
      ),
    }),
  };
}

function _getLockerDiag(theme: ResolvedVideoTheme) {
  return getRehearsalSlotDiagnostic({
    theme,
    boxNeighbor: createRehearsalNeighbor("locker.body", "sketch.box"),
    shapeNeighbor: createRehearsalNeighbor("interior.walls", "sketch.shape"),
    motionKinds: ["travel", "entrance", "exit"],
    motionNeighbor: createRehearsalNeighbor(
      "locker.hand",
      "motion.travel.easing",
    ),
  });
}

function _getStopSpecs(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): StaticSlotSpec[] {
  const roomDiag = getRehearsalSlotDiagnostic({
    theme,
    shapeNeighbor: createRehearsalNeighbor("classroom.frame", "sketch.shape"),
    motionKinds: ["travel"],
    motionNeighbor: createRehearsalNeighbor(
      "learner.travel",
      "motion.travel.easing",
    ),
  });
  return [
    {
      path: ["stops", 0, "label"],
      text: input.stops[0].label,
      x: 290,
      y: 190,
      width: 290,
      size: 14,
      maxLines: 3,
      diagnostic: _getLockerDiag(theme),
    },
    {
      path: ["stops", 1, "label"],
      text: input.stops[1].label,
      x: 650,
      y: 190,
      width: 260,
      size: 14,
      maxLines: 3,
      diagnostic: roomDiag,
    },
  ];
}

function _getPeopleSpecs(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): StaticSlotSpec[] {
  const peopleDiag = getRehearsalSlotDiagnostic({
    theme,
    boxNeighbor: input.showPracticeStrip
      ? createRehearsalNeighbor("practice.strip", "sketch.box")
      : undefined,
    shapeNeighbor: createRehearsalNeighbor("people.guides", "sketch.shape"),
    motionKinds: ["travel"],
    motionNeighbor: createRehearsalNeighbor(
      "people.guides",
      "motion.travel.easing",
    ),
  });
  return [
    {
      path: ["people", "learner"],
      text: input.people.learner,
      x: 48,
      y: 549,
      width: 390,
      size: 14,
      maxLines: 3,
      diagnostic: peopleDiag,
    },
    {
      path: ["people", "companion"],
      text: input.people.companion,
      x: 515,
      y: 549,
      width: 390,
      size: 14,
      maxLines: 3,
      diagnostic: peopleDiag,
    },
  ];
}

/**
 * Declares header, stop, people, and optional moving practice-strip text slots
 * for `school-transition-rehearsal` with exact obstacle and neighbor bounds.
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
  const obstacles = getRehearsalSceneObstacleBoxes({
    input,
    timeline,
    metrics,
  });
  const staticSpecs = [
    ..._getTopHeaderSpecs(input),
    _getChoiceSpec(input, theme),
    ..._getStopSpecs(input, theme),
    ..._getPeopleSpecs(input, theme),
  ];
  const slots = [
    ...staticSpecs.map((spec) => {
      return _buildStaticSlot(theme, obstacles, spec);
    }),
    ...getRehearsalPracticeStripSlots({ input, theme, timeline, metrics }),
  ];
  return withStockTextClearance(
    slots,
    getRehearsalClearanceRelations(input),
  ).map(_clampClearedSlot);
}
