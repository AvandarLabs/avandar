import { getStockTextLayoutFromSlot } from "../../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { GenericText } from "../../../graphics-common/GenericText";
import { useStockRawTextSlot } from "../../../primitives/useStockRawTextSlot";
import {
  SENTENCE_FONT_SIZE,
  type PlacedPhrasePart,
} from "../getPhrasePositionsFromSentenceParts";
import type {
  SingleLineTextSlot,
  StockTextLayout,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  part: PlacedPhrasePart;
  index: number;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
};

function _getCheckedPartLayout(slot: SingleLineTextSlot): StockTextLayout {
  const measured = getStockTextLayoutFromSlot(slot);
  if (!measured.ok) {
    throw new Error(
      measured.issues
        .map((issue) => {
          return `${issue.item}/${issue.slotId}: ${issue.reason}`;
        })
        .join("\n"),
    );
  }
  return measured.value;
}

/**
 * Renders one source sentence fragment using checked generic spans or the
 * exact original Classic `<text>` markup.
 */
export function SourceFragmentText({
  part,
  index,
  tokens,
}: Readonly<Props>): ReactNode {
  const slot = useStockRawTextSlot(`sentenceParts.${index}`);
  const measured = _getCheckedPartLayout(slot);
  if (measured.profile === "generic") {
    return (
      <GenericText
        fill={tokens.color.text}
        x={slot.x}
        y={slot.y}
        anchor="start"
        role={slot.role}
        style={measured.style}
        run={measured.layout.lines[0]?.run}
        slotId={slot.slotId}
      >
        {slot.text}
      </GenericText>
    );
  }
  return (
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
  );
}
