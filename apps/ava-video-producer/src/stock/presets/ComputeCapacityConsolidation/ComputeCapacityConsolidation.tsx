import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ComputeHeader } from "./ComputeHeader";
import { ComputeSummary } from "./ComputeSummary";
import { getComputeCapacityConsolidationTextSlots } from "./getComputeCapacityConsolidationTextSlots/getComputeCapacityConsolidationTextSlots";
import { HostBay } from "./HostBay/HostBay";
import { WorkBlocks } from "./WorkBlocks";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ComputeCapacityConsolidation.schema";
import type { ReactNode } from "react";
/** Explicit content joins the shared stock frame contract. */
export type Props = GraphicProps & { input: Input };
/** Supplied placements move whole jobs without inferring energy savings. */
export function ComputeCapacityConsolidation({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getComputeCapacityConsolidationTextSlots({ input, theme });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <ComputeHeader frame={frame} />
        {input.hosts.map((host, index) => {
          return (
            <HostBay
              key={host.id}
              input={input}
              index={index}
              frame={frame}
              accent={accent}
            />
          );
        })}
        <WorkBlocks input={input} frame={frame} />
        <ComputeSummary input={input} frame={frame} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
