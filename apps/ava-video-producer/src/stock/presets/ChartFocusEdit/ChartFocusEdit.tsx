import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ChartCategory } from "./ChartCategory/ChartCategory";
import { ChartHeadings } from "./ChartHeadings";
import { ChartScale } from "./ChartScale/ChartScale";
import { ChartUnitLabel } from "./ChartUnitLabel";
import { getChartFocusEditTextSlots } from "./getChartFocusEditTextSlots/getChartFocusEditTextSlots";
import { RefinementMotion } from "./RefinementMotion";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ChartFocusEdit.schema";
import type { ReactNode } from "react";

/** Complete chart props. The shared renderer owns the loop envelope. */
export type Props = GraphicProps & { input: Input };

/** Refine an already complete chart while preserving its scale and values. */
export function ChartFocusEdit({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const refinement = RefinementMotion.getRefinementFromFrame({ frame, motion });
  const slots = getChartFocusEditTextSlots({
    input,
    theme,
    canvas: { width: 960, height: 600 },
  });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g data-axis-maximum={input.axisMaximum}>
        <ChartHeadings input={input} frame={frame} accent={accent} />
        <ChartScale axisMaximum={input.axisMaximum} refinement={refinement} />
        {input.categories.map((category, index) => {
          return (
            <ChartCategory
              key={category.id}
              category={category}
              index={index}
              input={input}
              frame={frame}
              accent={accent}
            />
          );
        })}
        <ChartUnitLabel unitLabel={input.unitLabel} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
