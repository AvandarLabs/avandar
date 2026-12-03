import { getTextPresentationFromRun } from "../../../textMetrics/theme/getTextPresentationFromRun";
import type {
  TextRun,
  TextStyle,
} from "../../../textMetrics/textMetrics.types";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  slot: SingleLineTextSlot;
  activeText: string;
  fill: string;
  poolBalance?: number;
  allocationTotalId?: string;
  style: Readonly<TextStyle>;
  run: Readonly<TextRun> | undefined;
};

function _getAnchorOffset(
  anchor: SingleLineTextSlot["anchor"],
  advance: number,
): number {
  if (anchor === "middle") {
    return advance / 2;
  }
  return anchor === "end" ? advance : 0;
}

/** Paints checked generic numeric spans for `pooled-donor-allocation`. */
export function GenericAllocationRawText(props: Readonly<Props>): ReactNode {
  const { slot, activeText, fill, poolBalance, allocationTotalId, style, run } =
    props;
  const presentation = getTextPresentationFromRun({ style, run });
  const offset = _getAnchorOffset(slot.anchor, run?.advance ?? 0);
  return (
    <text
      data-pool-balance={poolBalance}
      data-allocation-total={allocationTotalId}
      data-text-slot={slot.slotId}
      aria-label={activeText}
      style={presentation.attributes}
      textAnchor="start"
      fill={fill}
    >
      {presentation.profile === "generic"
        ? presentation.spans.map((span, spanIndex) => {
            return (
              <tspan
                key={`${span.start}:${spanIndex}`}
                x={slot.x - offset + span.x}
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
