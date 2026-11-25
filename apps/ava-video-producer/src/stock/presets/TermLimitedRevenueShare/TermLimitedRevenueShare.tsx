import { CheckedLabels } from "../../primitives/CheckedLabels/CheckedLabels";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getTermLimitedRevenueShareTextSlots } from "./getTermLimitedRevenueShareTextSlots/getTermLimitedRevenueShareTextSlots";
import { RevenueLegend } from "./RevenueLegend/RevenueLegend";
import { RevenuePeriod } from "./RevenuePeriod";
import { RevenueTerm } from "./RevenueTerm/RevenueTerm";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./TermLimitedRevenueShare.schema";
import type { ReactNode } from "react";
/** Frame-driven independent cash-flow comparison. */
export type Props = GraphicProps & { input: Input };
/** Closes one temporary outlet without changing receipts or operating flow. */
export function TermLimitedRevenueShare({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getTermLimitedRevenueShareTextSlots({ input, theme });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <CheckedLabels
          slots={slots}
          ids={[
            "arrangement.label",
            "money.unitLabel",
            "copy.receipts",
            "copy.example",
          ]}
        />
        {input.periods.map((period, index) => {
          return (
            <RevenuePeriod
              key={period.id}
              period={period}
              index={index}
              frame={frame}
              input={input}
              accent={accent}
            />
          );
        })}
        <RevenueTerm frame={frame} input={input} accent={accent} />
        <RevenueLegend input={input} accent={accent} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
