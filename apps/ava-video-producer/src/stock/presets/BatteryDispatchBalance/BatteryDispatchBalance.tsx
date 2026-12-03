import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BatteryEquation } from "./BatteryEquation";
import { BatteryVessel } from "./BatteryVessel";
import { BatteryWindows } from "./BatteryWindows";
import { DispatchOperator } from "./DispatchOperator";
import { getBatteryDispatchBalanceTextSlots } from "./getBatteryDispatchBalanceTextSlots/getBatteryDispatchBalanceTextSlots";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./BatteryDispatchBalance.schema";
import type { ReactNode } from "react";
/** Inputs for BatteryDispatchBalance. */
type Props = GraphicProps & { input: Input };

/**
 * A finite battery fills before the authored later dispatch, with both losses.
 */
export function BatteryDispatchBalance({
  frame,
  accent,
  input,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getBatteryDispatchBalanceTextSlots({ input, theme });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <BatteryWindows />
        <DispatchOperator frame={frame} accent={accent} />
        <BatteryVessel frame={frame} accent={accent} input={input} />
        <BatteryEquation />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
