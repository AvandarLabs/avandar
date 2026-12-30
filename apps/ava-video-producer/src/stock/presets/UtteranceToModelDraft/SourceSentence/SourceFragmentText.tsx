import { getLetterSpacingFromTypeStyle } from "../../../graphics-common/getLetterSpacingFromTypeStyle";
import { PaintedSvgText } from "../../../graphics-common/PaintedSvgText/PaintedSvgText";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint/measureSlotForPaint";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  SENTENCE_FONT_SIZE,
  type PlacedPhrasePart,
} from "../getPhrasePositionsFromSentenceParts";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  part: PlacedPhrasePart;
  index: number;
  bounds: StockTextRectangle;
};

function _getFragmentSlot({
  part,
  index,
  role,
  bounds,
}: Readonly<Props & { role: ResolvedTypeStyle }>): SingleLineTextSlot {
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
  const { part } = props;
  const { color, text } = GraphicThemeHooks.useGraphicTokens();
  const role = text.graphic.data;
  const collector = useTextFitCollector();
  const slot = _getFragmentSlot({ ...props, role });
  const measured = measureSlotForPaint({ collector, slot });
  return (
    <PaintedSvgText fitted={measured} fill={color.text}>
      <text
        aria-label={part.text}
        x={part.x}
        y={part.y}
        fill={color.text}
        fontSize={SENTENCE_FONT_SIZE}
        fontFamily={role.fontFamily}
        fontWeight={role.fontWeight}
        letterSpacing={getLetterSpacingFromTypeStyle({
          style: role,
          fontSize: SENTENCE_FONT_SIZE,
        })}
        xmlSpace="preserve"
      >
        {part.text}
      </text>
    </PaintedSvgText>
  );
}
