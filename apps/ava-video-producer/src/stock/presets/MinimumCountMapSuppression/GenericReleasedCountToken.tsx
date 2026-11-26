import { getTextPresentationFromRun } from "../../../textMetrics/theme/getTextPresentationFromRun";
import type {
  TextRun,
  TextStyle,
} from "../../../textMetrics/textMetrics.types";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  slot: SingleLineTextSlot;
  value: number;
  x: number;
  y: number;
  fill: string;
  opacity: number;
  style: Readonly<TextStyle>;
  run: Readonly<TextRun> | undefined;
};

/** Paints checked generic released count spans for `ReleasedCountToken`. */
export function GenericReleasedCountToken({
  slot,
  value,
  x,
  y,
  fill,
  opacity,
  style,
  run,
}: Readonly<Props>): ReactNode {
  const presentation = getTextPresentationFromRun({ style, run });
  const anchorOffset = (run?.advance ?? 0) / 2;
  return (
    <text
      data-released-count={value}
      data-text-slot={slot.slotId}
      aria-label={String(value)}
      style={presentation.attributes}
      textAnchor="start"
      fill={fill}
      opacity={opacity}
    >
      {presentation.profile === "generic"
        ? presentation.spans.map((span, spanIndex) => {
            return (
              <tspan
                key={`${span.start}:${spanIndex}`}
                x={x - anchorOffset + span.x}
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
