import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CapabilityFocus } from "./CapabilityFocus";
import { CapabilityGrid } from "./CapabilityGrid";
import { CapabilityLegend } from "./CapabilityLegend/CapabilityLegend";
import { CapabilityRow } from "./CapabilityRow";
import { getMatrixTextSlots } from "./getMatrixTextSlots/getMatrixTextSlots";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./CapabilityMatrix.schema";
import type { ReactNode } from "react";
/** Frame-controlled categorical matrix with complete authored content. */
export type Props = GraphicProps & { input: Input };
/** A scanning rule resolves comparable categorical statements row by row. */
export function CapabilityMatrix({
  frame,
  accent,
  input,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getMatrixTextSlots({
    input,
    theme,
    canvas: { width: 960, height: 600 },
  });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <CapabilityGrid frame={frame} input={input} />
        {input.capabilities.map((row, index) => {
          return (
            <CapabilityRow key={row.id} {...{ row, index, input, frame }} />
          );
        })}
        <CapabilityFocus frame={frame} input={input} accent={accent} />
        <CapabilityLegend frame={frame} input={input} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
