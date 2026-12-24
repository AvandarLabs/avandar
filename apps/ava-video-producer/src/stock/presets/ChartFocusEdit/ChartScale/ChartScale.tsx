import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ChartRule, type LabelBox } from "../ChartRule";
import { useChartLine } from "../useChartLine";
import { ChartBaseline } from "./ChartBaseline";
import { ChartScaleLabel } from "./ChartScaleLabel";
import { ChartScaleMinorGrid } from "./ChartScaleMinorGrid";
import { ChartUnitLabel } from "./ChartUnitLabel";
import type { ChartLayout } from "../getChartLayoutFromInput";
import type { ReactNode } from "react";

type Props = {
  axisMaximum: number;
  /** What the scale counts. */
  unitLabel: string;
  layout: ChartLayout;
  /** How far the minor grid lines have stepped back. */
  recede: number;
  /** Labels that stand on the rules, or pass over them, on this frame. */
  labels: readonly LabelBox[];
};

/** The zero line, the maximum and the grid that every bar is read against. */
export function ChartScale({
  axisMaximum,
  unitLabel,
  layout,
  recede,
  labels,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useChartLine();
  const { plot, scale } = layout;
  return (
    <g>
      <ChartScaleMinorGrid plot={plot} recede={recede} labels={labels} />
      <g data-zero-baseline="fixed">
        <ChartBaseline plot={plot} />
        <ChartRule
          name="maximum"
          x={plot.right}
          top={plot.top}
          bottom={plot.bottom + strokeWidth / 2}
          stroke={tokens.color.inactive}
          labels={labels}
        />
      </g>
      <ChartScaleLabel
        value={0}
        x={plot.left}
        anchor="start"
        size={scale.size}
      />
      <ChartScaleLabel
        value={axisMaximum}
        x={plot.right + scale.trailing}
        anchor="end"
        size={scale.size}
      />
      <ChartUnitLabel text={unitLabel} plot={plot} />
    </g>
  );
}
