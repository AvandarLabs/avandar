import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ContourLabels } from "./ContourLabels";
import { ContourTreatment } from "./ContourTreatment/ContourTreatment";
import { getContourSedimentTextSlots } from "./getContourSedimentTextSlots/getContourSedimentTextSlots";
import { SedimentFlow } from "./SedimentFlow";
import { SedimentQuantities } from "./SedimentQuantities";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ContourSedimentRetention.schema";
import type { ReactNode } from "react";

/** Explicit content joins the shared stock frame contract. */
export type Props = GraphicProps & { input: Input };

/** Authored sediment settles inside and outside an unchanged mass boundary. */
export function ContourSedimentRetention({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getContourSedimentTextSlots({ input, theme });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <ContourLabels />
        <SedimentFlow input={input} frame={frame} />
        <ContourTreatment input={input} frame={frame} accent={accent} />
        <SedimentQuantities input={input} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
