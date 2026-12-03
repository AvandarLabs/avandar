import { getTextPresentationFromRun } from "../../../../textMetrics/theme/getTextPresentationFromRun";
import type {
  TextRun,
  TextStyle,
} from "../../../../textMetrics/textMetrics.types";
import type { SingleLineTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  slot: SingleLineTextSlot;
  text: string;
  x: number;
  y: number;
  fill: string;
  style: Readonly<TextStyle>;
  run: Readonly<TextRun> | undefined;
};

/** Paints checked generic tally total spans at their live display offset. */
export function GenericTallyTotal({
  slot,
  text,
  x,
  y,
  fill,
  style,
  run,
}: Readonly<Props>): ReactNode {
  if (text !== slot.text) {
    throw new Error(`${slot.item}/${slot.slotId}: invalid-input slotContext`);
  }
  const presentation = getTextPresentationFromRun({ style, run });
  return (
    <text
      data-text-slot={slot.slotId}
      aria-label={text}
      style={presentation.attributes}
      textAnchor="start"
      fill={fill}
    >
      {presentation.profile === "generic"
        ? presentation.spans.map((span, spanIndex) => {
            return (
              <tspan
                key={`${span.start}:${spanIndex}`}
                x={x + span.x}
                y={y + span.y}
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
