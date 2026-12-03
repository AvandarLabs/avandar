import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AllocationPlanner } from "./AllocationPlanner/AllocationPlanner";
import { AquiferBudget } from "./AquiferBudget";
import { AquiferCaptions } from "./AquiferCaptions";
import { AquiferCutaway } from "./AquiferCutaway";
import { getAquiferAllocationBalanceTextSlots } from "./getAquiferAllocationBalanceTextSlots/getAquiferAllocationBalanceTextSlots";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./AquiferAllocationBalance.schema";
import type { ReactNode } from "react";
/** Inputs for AquiferAllocationBalance. */
type Props = GraphicProps & { input: Input };
/**
 * The supplied allocation changes a bounded store while unallocated demand
 * stays hollow.
 */
export function AquiferAllocationBalance({
  frame,
  accent,
  input,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getAquiferAllocationBalanceTextSlots({ input, theme });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <AquiferCaptions />
        <AllocationPlanner frame={frame} accent={accent} input={input} />
        <AquiferCutaway frame={frame} accent={accent} input={input} />
        <AquiferBudget input={input} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
