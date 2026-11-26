import { getTextPresentationFromRun } from "../../../textMetrics/theme/getTextPresentationFromRun";
import type {
  TextRun,
  TextStyle,
} from "../../../textMetrics/textMetrics.types";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  slot: SingleLineTextSlot;
  fill: string;
  overlapCountIndex?: number;
  style: Readonly<TextStyle>;
  run: Readonly<TextRun> | undefined;
};

/** Paints checked generic single-line spans for raw overlap labels. */
export function GenericOverlapRawText({
  slot,
  fill,
  overlapCountIndex,
  style,
  run,
}: Readonly<Props>): ReactNode {
  const presentation = getTextPresentationFromRun({ style, run });
  const anchorOffset =
    slot.anchor === "end"
      ? (run?.advance ?? 0)
      : slot.anchor === "middle"
        ? (run?.advance ?? 0) / 2
        : 0;
  return (
    <text
      data-overlap-count={overlapCountIndex}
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
                x={slot.x - anchorOffset + span.x}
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
