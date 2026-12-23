import { BasinCaption } from "./BasinCaption";
import { BasinWater } from "./BasinWater";
import { OutletOperator } from "./OutletOperator";
import { StormwaterHeader } from "./StormwaterHeader";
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
  return (
    <g>
      <StormwaterHeader input={input} />
      <BasinCaption input={input} />
      <BasinWater input={input} frame={frame} accent={accent} />
      <OutletOperator frame={frame} accent={accent} />
      <WaterDestinations input={input} frame={frame} />
    </g>
  );
}
