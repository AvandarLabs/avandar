import { getTextPresentationFromRun } from "../../../textMetrics/theme/getTextPresentationFromRun";
import type {
  TextRun,
  TextStyle,
} from "../../../textMetrics/textMetrics.types";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  slot: SingleLineTextSlot;
  liveText: string;
  x: number;
  y: number;
  fill: string;
  dataTotal?: number;
  dataRetainedCredits?: number;
  style: Readonly<TextStyle>;
  run: Readonly<TextRun> | undefined;
};

function _getAnchorOffset(
  anchor: SingleLineTextSlot["anchor"],
  advance: number,
): number {
  return anchor === "middle" ? advance / 2 : anchor === "end" ? advance : 0;
}

/** Paints checked generic single-line spans for `MarketCheckedRawText`. */
export function GenericMarketRawText({
  slot,
  liveText,
  x,
  y,
  fill,
  dataTotal,
  dataRetainedCredits,
  style,
  run,
}: Readonly<Props>): ReactNode {
  const presentation = getTextPresentationFromRun({ style, run });
  const originX = x - _getAnchorOffset(slot.anchor, run?.advance ?? 0);
  const spans = presentation.profile === "generic" ? presentation.spans : [];
  return (
    <text
      data-total={dataTotal}
      data-retained-credits={dataRetainedCredits}
      data-text-slot={slot.slotId}
      aria-label={liveText}
      style={presentation.attributes}
      textAnchor="start"
      fill={fill}
    >
      {spans.map((span, spanIndex) => {
        return (
          <tspan
            key={`${span.start}:${spanIndex}`}
            x={originX + span.x}
            y={y + span.y}
            fontFamily={span.fontFamily}
            fontWeight={span.fontWeight}
            letterSpacing={span.letterSpacing}
          >
            {span.text}
          </tspan>
        );
      })}
    </text>
  );
}
