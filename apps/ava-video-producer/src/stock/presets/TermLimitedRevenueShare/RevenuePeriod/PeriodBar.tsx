import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BAR } from "../revenueLayout.constants";
import { PARTS, usePartColors } from "../usePartColors";
import { listFilledParts } from "./listFilledParts";
import type { PeriodPlace } from "../revenueLayout.constants";
import type { Input } from "../TermLimitedRevenueShare.schema";
import type { ReactNode } from "react";

type Props = {
  period: Input["periods"][number];
  place: PeriodPlace;
  accent: string;
  amounts: readonly number[];
  /** How much of the bar is filled, from 0 to 1. */
  reveal: number;
};

/** All receipts of a period, split into what is spent, shared and kept. */
export function PeriodBar({
  period: { id, receiptsMinor: total },
  place: { bar },
  accent,
  amounts,
  reveal,
}: Readonly<Props>): ReactNode {
  const { line } = GraphicThemeHooks.useGraphicTokens().color;
  const strokeWidth = useCappedStroke("hairline");
  const colors = usePartColors(accent);
  const parts = listFilledParts({ amounts, total, reveal });
  // The outline lies around the parts, so it covers none of a thin one.
  const outset = strokeWidth / 2;
  return (
    <g>
      <g data-bar={id}>
        <SteadyRect
          x={bar.x - outset}
          y={bar.y - outset}
          width={BAR.width + strokeWidth}
          height={BAR.height + strokeWidth}
          fill="none"
          stroke={line}
          strokeWidth={strokeWidth}
        />
      </g>
      {PARTS.map((part, portion) => {
        return (
          <rect
            key={part}
            data-portion={portion}
            x={bar.x + parts[portion].start}
            y={bar.y}
            width={parts[portion].width}
            height={BAR.height}
            fill={colors[portion]}
          />
        );
      })}
    </g>
  );
}
