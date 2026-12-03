import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ExceptionCase } from "./ExceptionCase/ExceptionCase";
import { ExceptionRoute } from "./ExceptionRoute/ExceptionRoute";
import { getExceptionDetourTextSlots } from "./getExceptionDetourTextSlots/getExceptionDetourTextSlots";
import { RuleGate } from "./RuleGate/RuleGate";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ExceptionDetour.schema";
import type { ReactNode } from "react";
/** Complete authored rule and exception content. */
export type Props = GraphicProps & { input: Input };
/** A case follows the exceptional route around an intact standard rule. */
export function ExceptionDetour({
  input,
  ...remainingProps
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getExceptionDetourTextSlots({ input, theme });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <RuleGate {...remainingProps} input={input} />
        <ExceptionRoute {...remainingProps} input={input} />
        <ExceptionCase {...remainingProps} input={input} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
