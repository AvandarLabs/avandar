import { getTextPresentationFromRun } from "../../../textMetrics/theme/getTextPresentationFromRun";
import type {
  TextRun,
  TextStyle,
} from "../../../textMetrics/textMetrics.types";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  slot: SingleLineTextSlot;
  value: string;
  isOutput: boolean;
  x: number;
  y: number;
  color: string;
  style: Readonly<TextStyle>;
  run: Readonly<TextRun> | undefined;
};

/**
 * Paints checked generic preview value spans for `PreviewValue` while keeping
 * raw data attributes and `xmlSpace="preserve"`.
 */
export function GenericPreviewValue({
  slot,
  value,
  isOutput,
  x,
  y,
  color,
  style,
  run,
}: Readonly<Props>): ReactNode {
  const presentation = getTextPresentationFromRun({ style, run });
  return (
    <text
      data-preview-input={isOutput ? undefined : value}
      data-preview-output={isOutput ? value : undefined}
      data-text-slot={slot.slotId}
      style={presentation.attributes}
      aria-label={value}
      xmlSpace="preserve"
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
