import { PaintedSvgText } from "../../../graphics-common/PaintedSvgText/PaintedSvgText";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import {
  SENTENCE_FONT_SIZE,
  type PlacedPhrasePart,
} from "../getPhrasePositionsFromSentenceParts";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  part: PlacedPhrasePart;
  index: number;
  bounds: StockTextRectangle;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
};

function _getFragmentSlot({
  part,
  index,
  tokens,
  bounds,
}: Readonly<Props>): SingleLineTextSlot {
  const role = tokens.text.graphic.data;
  return {
    item: "utterance-to-model-draft",
    slotId: `sentenceParts.${index}`,
    fieldPath: ["sentenceParts", index, "text"],
    tokenPath: "text.graphic.data",
    policy: "single-line" as const,
    text: part.effectiveText ?? part.text,
    role: part.suppressCapitalize
      ? { ...role, textTransform: undefined }
      : role,
    fontSize: SENTENCE_FONT_SIZE,
    x: part.x,
    y: part.y,
    width: Math.max(0.01, 900 - part.x),
    classicValidation: { policy: "unbounded" as const, allowParagraphs: true },
    availableBounds: bounds,
  };
}

/**
 * Renders one source sentence fragment using checked generic spans or the
 * exact original Classic `<text>` markup.
 */
export function SourceFragmentText(props: Readonly<Props>): ReactNode {
  const { part, tokens } = props;
  const collector = useTextFitCollector();
  const slot = _getFragmentSlot(props);
  const measured = measureSlotForPaint({ collector, slot });
  return (
    <PaintedSvgText fitted={measured} fill={tokens.color.text}>
      <text
        aria-label={part.text}
        x={part.x}
        y={part.y}
        fill={tokens.color.text}
        fontSize={SENTENCE_FONT_SIZE}
        fontFamily={tokens.text.graphic.data.fontFamily}
        fontWeight={tokens.text.graphic.data.fontWeight}
        xmlSpace="preserve"
      >
        {part.text}
      </text>
    </PaintedSvgText>
  );
}
