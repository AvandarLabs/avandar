import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CarbonAccounting } from "./CarbonAccounting";
import { CarbonBoundaryLabel } from "./CarbonBoundaryLabel/CarbonBoundaryLabel";
import { CarbonCheckedFitText } from "./CarbonCheckedFitText";
import { CarbonDecisionActionLabel } from "./CarbonDecisionActionLabel/CarbonDecisionActionLabel";
import { CarbonDecisionActorLabel } from "./CarbonDecisionActorLabel/CarbonDecisionActorLabel";
import { CarbonPhysical } from "./CarbonPhysical";
import { DEFAULT_INPUT } from "./CarbonStorageAccounting.fixtures";
import { CarbonStorageAccountingDisclaimerLabel } from "./CarbonStorageAccountingDisclaimerLabel/CarbonStorageAccountingDisclaimerLabel";
import { getCarbonStorageTextSlots } from "./getCarbonStorageTextSlots/getCarbonStorageTextSlots";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./CarbonStorageAccounting.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };
/**
 * Physical retained mass and signed CO2e accounting share an explicit boundary.
 */
export function CarbonStorageAccounting({
  input = DEFAULT_INPUT,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getCarbonStorageTextSlots({ input, theme });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <g data-boundary>
          <CarbonBoundaryLabel input={input} />
          <CarbonCheckedFitText slotId="boundary.periodLabel" />
          <CarbonCheckedFitText slotId="boundary.includedActivities" />
        </g>
        <CarbonDecisionActorLabel input={input} />
        <CarbonDecisionActionLabel input={input} />
        <CarbonPhysical input={input} frame={frame} accent={accent} />
        <CarbonAccounting input={input} frame={frame} accent={accent} />
        <CarbonStorageAccountingDisclaimerLabel input={input} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
