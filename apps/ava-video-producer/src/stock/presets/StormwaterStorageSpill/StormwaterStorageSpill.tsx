import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BasinCaption } from "./BasinCaption";
import { BasinWater } from "./BasinWater";
import { getStormwaterStorageSpillTextSlots } from "./getStormwaterStorageSpillTextSlots/getStormwaterStorageSpillTextSlots";
import { OutletOperator } from "./OutletOperator";
import { SceneLabel } from "./SceneLabel";
import { WaterDestinations } from "./WaterDestinations";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./StormwaterStorageSpill.schema";
import type { ReactNode } from "react";
/** Explicit content joins the shared stock frame contract. */
export type Props = GraphicProps & { input: Input };
/**
 * Supplied event volumes partition through a finite basin and visible spill.
 */
export function StormwaterStorageSpill({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getStormwaterStorageSpillTextSlots({ input, theme });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <SceneLabel slotId="boundary.locationLabel" />
        <SceneLabel slotId="boundary.periodLabel" />
        <SceneLabel slotId="decision.actorLabel" />
        <SceneLabel slotId="decision.actionLabel" />
        <SceneLabel slotId="copy.inflow" />
        <BasinCaption />
        <BasinWater input={input} frame={frame} accent={accent} />
        <OutletOperator frame={frame} accent={accent} />
        <WaterDestinations input={input} frame={frame} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
