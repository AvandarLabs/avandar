import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./InterpretedCaseDialogue.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  turnIndex: number;
  interpreted: boolean;
  x: number;
  y: number;
};
function useBubbleContainer({
  x,
  y,
  interpreted,
}: Readonly<Pick<Props, "x" | "y" | "interpreted">>) {
  const { corner, stroke, text } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  if (VIDEO_FONT_REGISTRY[text.graphic.data.fontId].source !== "curated") {
    return undefined;
  }
  return {
    left: x,
    top: y,
    width: interpreted ? 382 : 402,
    height: interpreted ? 150 : 155,
    radius: scales.corner(corner.card),
    stroke: scales.stroke(interpreted ? stroke.hairline : stroke.default) / 2,
  };
}

type WordingFitOptions = {
  prefix: string;
  wordingType: string;
  wordingField: string;
  turnIndex: number;
  speaker: string;
  languageField: string;
  container: ReturnType<typeof useBubbleContainer>;
};

function _createWordingFits(options: Readonly<WordingFitOptions>) {
  const {
    prefix,
    wordingType,
    wordingField,
    turnIndex,
    speaker,
    languageField,
    container,
  } = options;
  return [
    {
      slotId: `${prefix}.${wordingType}.speaker`,
      fieldPath: ["people", speaker],
      container,
    },
    {
      slotId: `${prefix}.${wordingType}.language`,
      fieldPath: ["languages", languageField],
      container,
    },
    {
      slotId: `${prefix}.${wordingField}`,
      fieldPath: ["turns", turnIndex, wordingField],
      container,
    },
  ];
}

/** Speaker, authored language and exact wording share one readable bubble. */
export function DialogueWording({
  input,
  turnIndex,
  interpreted,
  x,
  y,
}: Readonly<Props>): ReactNode {
  const turn = input.turns[turnIndex];
  const languageField = interpreted
    ? turn.speaker === "participant"
      ? "worker"
      : "participant"
    : turn.speaker;
  const wordingField = interpreted ? "interpretedText" : "originalText";
  const wordingType = interpreted ? "interpreted" : "original";
  const container = useBubbleContainer({ x, y, interpreted });
  const left = x + 15;
  const width = interpreted ? 352 : 372;
  const prefix = `turns.${turnIndex}`;
  const fits = _createWordingFits({
    prefix,
    wordingType,
    wordingField,
    turnIndex,
    speaker: turn.speaker,
    languageField,
    container,
  });
  return (
    <LabelSlots
      fits={fits}
      labels={[
        [input.people[turn.speaker], left, y + 20, width, 12, 2],
        [input.languages[languageField], left, y + 55, width, 12, 2],
        [turn[wordingField], left, y + 90, width, interpreted ? 12 : 14, 4],
      ]}
    />
  );
}
