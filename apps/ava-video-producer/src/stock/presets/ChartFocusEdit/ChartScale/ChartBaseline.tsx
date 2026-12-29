import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useChartLine } from "../useChartLine";
import type { ChartLayout } from "../getChartLayoutFromInput";
import type { ReactNode } from "react";

type Props = { plot: ChartLayout["plot"] };

/** The zero line that every bar starts from, and the line under the plot. */
export function ChartBaseline({ plot }: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useChartLine();
  const { left, right, top, bottom } = plot;
  const line = {
    profile: sketch.shape,
    stroke: color.inactive,
    strokeWidth,
  };
  // The corner is closed when the zero line reaches the line's lower edge.
  const foot = bottom + strokeWidth / 2;
  return (
    <>
      <g data-rule="zero">
        <SteadyShape
          {...line}
          shape={{ kind: "line", x1: left, x2: left, y1: top, y2: foot }}
        />
      </g>
      <SteadyShape
        {...line}
        shape={{ kind: "line", x1: left, x2: right, y1: bottom, y2: bottom }}
      />
    </>
  );
}
