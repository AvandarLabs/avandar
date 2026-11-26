import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  INTERPRETED_DIALOGUE_ITEM,
  createDialogueNeighbor,
  getDialogueSlotDiagnostic,
  type DialogueBubbleRect,
  type DialogueThemeMetrics,
} from "../InterpretedCaseDialogueTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../InterpretedCaseDialogue.schema";

type BubbleSlotSpec = {
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  yOffset: number;
  fontSize: FitTextSize;
  maxLines: number;
};

function _getBubbleInteriorBounds(
  slot: WrappedTextSlot,
  bubble: Readonly<DialogueBubbleRect>,
  cardRadius: number,
): StockTextRectangle {
  const cornerInset = getRoundedRectInsetFromTextSlot({
    slot,
    width: bubble.width,
    height: bubble.height,
    radius: cardRadius,
    stroke: bubble.strokeHalf,
    top: bubble.y,
  });
  const left = bubble.x + bubble.strokeHalf + cornerInset;
  const right = bubble.x + bubble.width - bubble.strokeHalf - cornerInset;
  const top = bubble.y + bubble.strokeHalf;
  const bottom = bubble.y + bubble.height - bubble.strokeHalf;
  return getIntersectedStockBounds(STOCK_TEXT_CANVAS, {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottom - top),
  });
}

function _getBubbleSlotSpecs(
  input: Readonly<Input>,
  bubble: Readonly<DialogueBubbleRect>,
): BubbleSlotSpec[] {
  const turn = input.turns[bubble.turnIndex];
  const languageRole = bubble.interpreted
    ? turn.speaker === "participant"
      ? "worker"
      : "participant"
    : turn.speaker;
  return [
    {
      slotId: `${bubble.slotPrefix}.speaker`,
      fieldPath: ["people", turn.speaker],
      text: input.people[turn.speaker],
      yOffset: 20,
      fontSize: 12,
      maxLines: 2,
    },
    {
      slotId: `${bubble.slotPrefix}.language`,
      fieldPath: ["languages", languageRole],
      text: input.languages[languageRole],
      yOffset: 55,
      fontSize: 12,
      maxLines: 2,
    },
    {
      slotId: `${bubble.slotPrefix}.text`,
      fieldPath: [
        "turns",
        bubble.turnIndex,
        bubble.interpreted ? "interpretedText" : "originalText",
      ],
      text: bubble.interpreted ? turn.interpretedText : turn.originalText,
      yOffset: 90,
      fontSize: bubble.interpreted ? 12 : 14,
      maxLines: 4,
    },
  ];
}

/** Builds speaker, language, and wording slots inside one rounded bubble. */
export function getDialogueBubbleSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  bubble: Readonly<DialogueBubbleRect>,
  metrics: Readonly<DialogueThemeMetrics>,
): WrappedTextSlot[] {
  const textWidth = bubble.interpreted ? 352 : 372;
  const diagnostic = getDialogueSlotDiagnostic({
    theme,
    boxNeighbor: createDialogueNeighbor(bubble.slotPrefix, "sketch.box"),
    motionNeighbor: createDialogueNeighbor(
      `${bubble.slotPrefix}.fade`,
      "motion.reveal.easing",
    ),
  });
  return _getBubbleSlotSpecs(input, bubble).map((spec) => {
    const baseSlot: WrappedTextSlot = {
      ...getStockLabelSlot(
        theme,
        INTERPRETED_DIALOGUE_ITEM,
        spec.fieldPath,
        spec.text,
        bubble.x + 15,
        bubble.y + spec.yOffset,
        textWidth,
        spec.fontSize,
        spec.maxLines,
      ),
      slotId: spec.slotId,
    };
    return {
      ...baseSlot,
      availableBounds: _getBubbleInteriorBounds(
        baseSlot,
        bubble,
        metrics.cardRadius,
      ),
      ...diagnostic,
    };
  });
}
