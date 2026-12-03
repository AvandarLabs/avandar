import { getTextPresentationFromRun } from "../../../../textMetrics/theme/getTextPresentationFromRun";
import type {
  TextRun,
  TextStyle,
} from "../../../../textMetrics/textMetrics.types";
import type { SingleLineTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  slot: SingleLineTextSlot;
  goodId: string;
  quantityText: string;
  style: Readonly<TextStyle>;
  run: Readonly<TextRun> | undefined;
};

/** Paints checked generic shelf quantity counter spans. */
export function GenericGoodQuantityText({
  slot,
  goodId,
  quantityText,
  style,
  run,
}: Readonly<Props>): ReactNode {
  const allowedTexts = new Set([slot.text, ...(slot.envelopeTexts ?? [])]);
  if (!allowedTexts.has(quantityText)) {
    throw new Error(`${slot.item}/${slot.slotId}: invalid-input slotContext`);
  }
  const presentation = getTextPresentationFromRun({ style, run });
  return (
    <text
      data-quantity={goodId}
      data-text-slot={slot.slotId}
      aria-label={quantityText}
      style={presentation.attributes}
      textAnchor="start"
      fill="currentColor"
    >
      {presentation.profile === "generic"
        ? presentation.spans.map((span, spanIndex) => {
            return (
              <tspan
                key={`${span.start}:${spanIndex}`}
                x={slot.x + span.x}
                y={slot.y + span.y}
                fontFamily={span.fontFamily}
                fontWeight={span.fontWeight}
                letterSpacing={span.letterSpacing}
              >
                {span.text}
              </tspan>
            );
          })
        : null}
    </text>
  );
}
