import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PLAN_ROWS } from "../planLayout.constants";
import type { ReactNode } from "react";

type Props = {
  id: string;
  /** The upper edge of the row. */
  top: number;
  accent: string;
};

/** From the upper edge of a row to its bars, and how long they are. */
const BAR = { y: 15, category: 130, measure: 70 };

/** A bar in place of each value of a row whose values stay hidden. */
export function LocalRowBars({ id, top, accent }: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("emphasis");
  const stroke = useQuietLineColor({ accent, on: "surface" });
  const { category, measure } = PLAN_ROWS;
  const y = top + BAR.y;
  return (
    <g data-hidden-cells={id}>
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${category} ${y} h${BAR.category} M${measure} ${y} h${BAR.measure}`,
        }}
        profile={sketch.shape}
        {...{ stroke, strokeWidth }}
      />
    </g>
  );
}
