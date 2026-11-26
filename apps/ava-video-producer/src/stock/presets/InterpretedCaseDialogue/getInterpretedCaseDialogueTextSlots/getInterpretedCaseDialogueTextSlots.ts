import {
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  INTERPRETED_DIALOGUE_ITEM,
  getDialogueBubbleRects,
  getDialogueThemeMetrics,
  getDialogueTimelineFromTheme,
} from "../InterpretedCaseDialogueTextGeometry";
import { clearDialogueTextSlots } from "./clearDialogueTextSlots";
import { getDialogueBubbleSlots } from "./getDialogueBubbleSlots";
import { getDialogueClearanceRelations } from "./getDialogueClearanceRelations";
import { getDialogueOuterObstacles } from "./getDialogueOuterObstacles";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../InterpretedCaseDialogue.schema";

type OuterSlotSpec = {
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
};

function _createOuterSpec(
  fieldPath: ReadonlyArray<string | number>,
  text: string,
  placement: readonly [number, number, number, FitTextSize, number],
): OuterSlotSpec {
  const [x, y, width, fontSize, maxLines] = placement;
  return { fieldPath, text, x, y, width, fontSize, maxLines };
}

function _getOuterSlotSpecs(input: Readonly<Input>): OuterSlotSpec[] {
  return [
    _createOuterSpec(
      ["labels", "example"],
      input.labels.example,
      [48, 40, 864, 16, 2],
    ),
    _createOuterSpec(
      ["labels", "original"],
      input.labels.original,
      [65, 80, 385, 12, 3],
    ),
    _createOuterSpec(
      ["labels", "interpreted"],
      input.labels.interpreted,
      [527, 80, 385, 12, 3],
    ),
    _createOuterSpec(
      ["people", "participant"],
      input.people.participant,
      [48, 550, 280, 12, 3],
    ),
    _createOuterSpec(
      ["people", "worker"],
      input.people.worker,
      [650, 550, 280, 12, 3],
    ),
    _createOuterSpec(
      ["people", "interpreter"],
      input.people.interpreter,
      [330, 550, 300, 12, 3],
    ),
  ];
}

function _createOuterSlot(
  theme: ResolvedVideoTheme,
  spec: Readonly<OuterSlotSpec>,
): WrappedTextSlot {
  return getStockLabelSlot(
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
  const baseSlots = [
    ..._getOuterSlotSpecs(input).map((spec) => {
      return _createOuterSlot(theme, spec);
    }),
    ...bubbles.flatMap((bubble) => {
      return getDialogueBubbleSlots(input, theme, bubble);
    }),
  ];
  const clearedTextSlots = withStockTextClearance(
    baseSlots,
    getDialogueClearanceRelations(baseSlots),
  );
  return clearDialogueTextSlots({
    slots: clearedTextSlots,
    theme,
    bubbles,
    cardRadius: metrics.cardRadius,
    outerObstacles,
  });
}
