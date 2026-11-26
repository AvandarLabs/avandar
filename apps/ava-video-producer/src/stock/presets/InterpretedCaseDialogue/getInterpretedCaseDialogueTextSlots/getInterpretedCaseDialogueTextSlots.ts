import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  INTERPRETED_DIALOGUE_ITEM,
  createDialogueNeighbor,
  getDialogueBubbleRects,
  getDialogueSlotDiagnostic,
  getDialogueThemeMetrics,
  getDialogueTimelineFromTheme,
} from "../InterpretedCaseDialogueTextGeometry";
import { getDialogueBubbleSlots } from "./getDialogueBubbleSlots";
import { getDialogueClearanceRelations } from "./getDialogueClearanceRelations";
import { getDialogueOuterObstacles } from "./getDialogueOuterObstacles";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../InterpretedCaseDialogue.schema";

type OuterSlotSpec = {
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
  hasBoxNeighbor: boolean;
  hasShapeNeighbor: boolean;
  hasMotionNeighbor: boolean;
};

const CANVAS_EDGES = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
} as const;

function _outerSpec(
  fieldPath: ReadonlyArray<string | number>,
  text: string,
  placement: readonly [number, number, number, FitTextSize, number],
  flags: readonly [boolean, boolean, boolean],
): OuterSlotSpec {
  const [x, y, width, fontSize, maxLines] = placement;
  const [hasBoxNeighbor, hasShapeNeighbor, hasMotionNeighbor] = flags;
  return {
    fieldPath,
    text,
    x,
    y,
    width,
    fontSize,
    maxLines,
    hasBoxNeighbor,
    hasShapeNeighbor,
    hasMotionNeighbor,
  };
}

function _getOuterSlotSpecs(input: Readonly<Input>): OuterSlotSpec[] {
  return [
    _outerSpec(
      ["labels", "example"],
      input.labels.example,
      [48, 40, 864, 16, 2],
      [false, false, false],
    ),
    _outerSpec(
      ["labels", "original"],
      input.labels.original,
      [65, 80, 385, 12, 3],
      [true, false, false],
    ),
    _outerSpec(
      ["labels", "interpreted"],
      input.labels.interpreted,
      [527, 80, 385, 12, 3],
      [true, false, false],
    ),
    _outerSpec(
      ["people", "participant"],
      input.people.participant,
      [48, 550, 280, 12, 3],
      [true, true, true],
    ),
    _outerSpec(
      ["people", "worker"],
      input.people.worker,
      [650, 550, 280, 12, 3],
      [true, true, true],
    ),
    _outerSpec(
      ["people", "interpreter"],
      input.people.interpreter,
      [330, 550, 300, 12, 3],
      [true, true, true],
    ),
  ];
}

function _buildOuterSlot(
  theme: ResolvedVideoTheme,
  obstacles: readonly StockObstacleBox[],
  spec: Readonly<OuterSlotSpec>,
): WrappedTextSlot {
  const baseSlot = getStockLabelSlot(
    theme,
    INTERPRETED_DIALOGUE_ITEM,
    spec.fieldPath,
    spec.text,
    spec.x,
    spec.y,
    spec.width,
    spec.fontSize,
    spec.maxLines,
  );
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: CANVAS_EDGES,
      obstacles,
    }),
    ...getDialogueSlotDiagnostic({
      theme,
      boxNeighbor: spec.hasBoxNeighbor
        ? createDialogueNeighbor("dialogue.box", "sketch.box")
        : undefined,
      shapeNeighbor: spec.hasShapeNeighbor
        ? createDialogueNeighbor("dialogue.peopleShape", "sketch.shape")
        : undefined,
      motionNeighbor: spec.hasMotionNeighbor
        ? createDialogueNeighbor("dialogue.gestures", "motion.reveal.easing")
        : undefined,
    }),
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

/**
 * Declares every legend, people, and rounded-bubble text slot for
 * `interpreted-case-dialogue` across `paired` and `stacked` layouts.
 */
export function getInterpretedCaseDialogueTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const metrics = getDialogueThemeMetrics(theme);
  const bubbles = getDialogueBubbleRects(input, metrics);
  const outerObstacles = getDialogueTimelineFromTheme(theme).flatMap((pose) => {
    return getDialogueOuterObstacles(input, bubbles, pose, metrics);
  });
  const slots = [
    ..._getOuterSlotSpecs(input).map((spec) => {
      return _buildOuterSlot(theme, outerObstacles, spec);
    }),
    ...bubbles.flatMap((bubble) => {
      return getDialogueBubbleSlots(input, theme, bubble, metrics);
    }),
  ];
  return withStockTextClearance(
    slots,
    getDialogueClearanceRelations(bubbles),
  ).map(_clampClearedSlot);
}
