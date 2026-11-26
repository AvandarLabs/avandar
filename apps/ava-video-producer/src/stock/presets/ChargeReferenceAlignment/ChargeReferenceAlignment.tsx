import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ChargeCheckedLabel } from "./ChargeCheckedLabel";
import { ChargeRulers } from "./ChargeRulers";
import { ContextWindows } from "./ContextWindows";
import { getChargeReferenceAlignmentTextSlots } from "./getChargeReferenceAlignmentTextSlots/getChargeReferenceAlignmentTextSlots";
import { getComparisonFromInput } from "./getComparisonFromInput";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ChargeReferenceAlignment.schema";
import type { ReactNode } from "react";
/** Complete fictional source and reference comparison. */
export type Props = GraphicProps & { input: Input };
/** Only identical context opens the signed monetary comparison. */
export function ChargeReferenceAlignment({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getChargeReferenceAlignmentTextSlots({ input, theme });
  const { isMatched } = getComparisonFromInput(input);
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g data-comparison-matched={isMatched}>
        <g>
          <ChargeCheckedLabel slotId="copy.invoice" />
          <ChargeCheckedLabel slotId="copy.reference" />
          <ChargeCheckedLabel slotId="reference.sourceLabel" />
          <ChargeCheckedLabel slotId="money.currencyLabel" />
          <ChargeCheckedLabel slotId="copy.example" />
        </g>
        <ContextWindows input={input} frame={frame} accent={accent} />
        <g>
          <ChargeCheckedLabel
            slotId={isMatched ? "copy.matched" : "copy.unmatched"}
          />
          <ChargeCheckedLabel slotId="copy.review" />
        </g>
        <ChargeRulers input={input} frame={frame} accent={accent} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
