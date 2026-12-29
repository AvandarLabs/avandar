import { Motion } from "../../../../motion";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ChartRule, type LabelBox } from "../ChartRule";
import type { ChartLayout } from "../getChartLayoutFromInput";
import type { ReactNode } from "react";

type Props = {
  plot: ChartLayout["plot"];
  /** How far the lines have stepped back. */
  recede: number;
  /** Labels that stand on the lines, or pass over them, on this frame. */
  labels: readonly LabelBox[];
};

/** How many equal parts the grid divides the scale into. */
const NUM_PARTS = 5;
/** How far over the zero baseline the lines end. */
const FOOT = 10;

/** The lines between zero and the maximum, which step back for the bars. */
export function ChartScaleMinorGrid({
  plot,
  recede,
  labels,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { guide } = tokens.alpha;
  return (
    <g
      data-minor-grid="plot"
      opacity={Motion.mix({
        t: recede,
        from: guide,
        to: Math.min(guide, atomic.opacity["6"]),
      })}
    >
      {Array.from({ length: NUM_PARTS - 1 }, (_, index) => {
        const part = (index + 1) / NUM_PARTS;
        return (
          <ChartRule
            key={part}
            name={`minor-${index + 1}`}
            x={plot.left + part * (plot.right - plot.left)}
            top={plot.top}
            bottom={plot.bottom - FOOT}
            stroke={tokens.color.line}
            labels={labels}
          />
        );
      })}
    </g>
  );
}
