import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RevenueCheckedSlot } from "./RevenueCheckedSlot";
import { RevenuePortions } from "./RevenuePortions";
import {
  getRevenuePeriodAmounts,
  getRevenuePeriodOrigin,
} from "./RevenueShareTextGeometry";
import type { Input } from "./TermLimitedRevenueShare.schema";
import type { ReactNode } from "react";

type Props = {
  period: Input["periods"][number];
  index: number;
  frame: number;
  input: Input;
  accent: string;
};
/** Equal-width receipt strips partition exact integer minor-unit flows. */
export function RevenuePeriod(props: Readonly<Props>): ReactNode {
  const { period, index, frame, input, accent } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { distribution, retained, amounts } = getRevenuePeriodAmounts(
    period,
    input.arrangement.rateBasisPoints,
  );
  const reveal = motion.ramp(
    frame,
    index === 0 ? 12 : 96,
    motion.scale(index === 0 ? 53 : 44),
    motion.travel.easing,
  );
  const { x, y } = getRevenuePeriodOrigin(input.arrangementLayout, index);
  return (
    <g
      data-period={period.id}
      data-distribution={distribution}
      data-retained={retained}
      data-reveal={reveal}
      transform={`translate(${x} ${y})`}
    >
      <RevenueCheckedSlot slotId={`periods.${index}.label`} localOrigin />
      <StockRect
        y={45}
        width={340}
        height={40}
        fill="none"
        stroke={tokens.color.line}
      />
      <RevenuePortions
        periodIndex={index}
        amounts={amounts}
        receipts={period.receiptsMinor}
        reveal={reveal}
        input={input}
        accent={accent}
      />
    </g>
  );
}
