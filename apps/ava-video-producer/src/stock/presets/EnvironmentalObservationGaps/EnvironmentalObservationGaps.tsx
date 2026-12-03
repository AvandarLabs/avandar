import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getEnvironmentalObservationTextSlots } from "./getEnvironmentalObservationTextSlots/getEnvironmentalObservationTextSlots";
import { ObservationCaptions } from "./ObservationCaptions";
import { ObservationContext } from "./ObservationContext/ObservationContext";
import { ObservationFieldTeam } from "./ObservationFieldTeam";
import { ObservationTile } from "./ObservationTile/ObservationTile";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./EnvironmentalObservationGaps.schema";
import type { ReactNode } from "react";

/** Inputs for EnvironmentalObservationGaps. */
type Props = GraphicProps & { input: Input };

/** Cell-area gaps persist beneath separately placed point observations. */
export function EnvironmentalObservationGaps({
  frame,
  accent,
  id,
  input,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getEnvironmentalObservationTextSlots({ input, theme });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <ObservationContext input={input} />
        <ObservationTile frame={frame} accent={accent} id={id} input={input} />
        <ObservationFieldTeam frame={frame} input={input} />
        <ObservationCaptions input={input} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
