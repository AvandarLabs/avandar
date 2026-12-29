import { AmountWords } from "./AmountWords";
import { CELLS } from "./chargePlaceHelpers";
import { getAmountText } from "./getAmountText";
import type { Input } from "./ChargeReferenceAlignment.schema";
import type { ChargeComparison } from "./getComparisonFromInput";
import type { ReactNode } from "react";

type Props = { input: Input; comparison: ChargeComparison };

/** Two amounts that may not be compared, each under its own source. */
export function SeparateAmounts({
  input,
  comparison,
}: Readonly<Props>): ReactNode {
  return (["invoice", "reference"] as const).map((source, index) => {
    const minor = [comparison.billed, comparison.reference][index];
    const column = {
      x: [CELLS.billedX, CELLS.outX][index],
      width: CELLS.width,
    };
    return (
      <g key={source} data-total-minor={minor}>
        <AmountWords
          source={source}
          name={input.copy[source]}
          amount={getAmountText({ minor, money: input.money })}
          rooms={{
            name: { ...column, y: 386, bottom: 418, maxLines: 2 },
            amount: { ...column, y: 430, bottom: 450, maxLines: 1 },
          }}
        />
      </g>
    );
  });
}
