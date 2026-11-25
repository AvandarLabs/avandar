import { getTextPresentationFromRun } from "../../../textMetrics/theme/getTextPresentationFromRun";
import type {
  TextRun,
  TextStyle,
} from "../../../textMetrics/textMetrics.types";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  slot: SingleLineTextSlot;
  color: string;
  opacity: number;
  style: Readonly<TextStyle>;
  run: Readonly<TextRun> | undefined;
};

/**
 * Paints the checked generic opening question mark spans for
 * `ConflictQuestionMark`.
 */
export function GenericQuestionMark({
  slot,
  color,
  opacity,
  style,
  run,
}: Readonly<Props>): ReactNode {
  const presentation = getTextPresentationFromRun({ style, run });
  const anchorOffset = (run?.advance ?? 0) / 2;
  return (
    <text
      data-text-slot={slot.slotId}
      style={presentation.attributes}
      textAnchor="start"
      fill={color}
      opacity={opacity}
      aria-hidden="true"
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
