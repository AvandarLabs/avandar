import { getTextPresentationFromRun } from "../../../../textMetrics/theme/getTextPresentationFromRun";
import type {
  TextRun,
  TextStyle,
} from "../../../../textMetrics/textMetrics.types";
import type { SingleLineTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  slot: SingleLineTextSlot;
  index: number;
  fill: string;
  style: Readonly<TextStyle>;
  run: Readonly<TextRun> | undefined;
};

/** Paints checked generic body-role quantity total spans below one key. */
export function GenericQuantityTotal({
  slot,
  index,
  fill,
  style,
  run,
}: Readonly<Props>): ReactNode {
  const presentation = getTextPresentationFromRun({ style, run });
  return (
    <text
      data-quantity-total={index}
      data-text-slot={slot.slotId}
      aria-label={slot.text}
      style={presentation.attributes}
      textAnchor="start"
      fill={fill}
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
