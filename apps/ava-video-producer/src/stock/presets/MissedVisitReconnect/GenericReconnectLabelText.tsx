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
  dataGroupTotal?: number;
  dataAttemptTotal?: number;
  style: Readonly<TextStyle>;
  run: Readonly<TextRun> | undefined;
};

/** Paints checked generic label-role spans for `CheckedReconnectLabelText`. */
export function GenericReconnectLabelText({
  slot,
  fill,
  dataGroupTotal,
  dataAttemptTotal,
  style,
  run,
}: Readonly<Props>): ReactNode {
  const presentation = getTextPresentationFromRun({ style, run });
  return (
    <text
      data-group-total={dataGroupTotal}
      data-attempt-total={dataAttemptTotal}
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
