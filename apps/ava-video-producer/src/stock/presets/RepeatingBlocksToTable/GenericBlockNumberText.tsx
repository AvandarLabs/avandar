import { getTextPresentationFromRun } from "../../../textMetrics/theme/getTextPresentationFromRun";
import type {
  TextRun,
  TextStyle,
} from "../../../textMetrics/textMetrics.types";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  slot: SingleLineTextSlot;
  index: number;
  x: number;
  y: number;
  color: string;
  style: Readonly<TextStyle>;
  run: Readonly<TextRun> | undefined;
};

/** Paints measured generic ordinal spans for `BlockNumberText`. */
export function GenericBlockNumberText({
  slot,
  index,
  x,
  y,
  color,
  style,
  run,
}: Readonly<Props>): ReactNode {
  const presentation = getTextPresentationFromRun({ style, run });
  return (
    <text
      data-block-number={index + 1}
      data-text-slot={slot.slotId}
      style={presentation.attributes}
      aria-label={slot.text}
      textAnchor="start"
      fill={color}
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
