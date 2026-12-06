import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RevenueAmount } from "./RevenueAmount";
import type { Input } from "./TermLimitedRevenueShare.schema";
import type { ReactNode } from "react";

type Props = {
  amounts: number[];
  index: number;
  canvasOffset: { x: number; y: number };
  receipts: number;
  reveal: number;
  input: Input;
  accent: string;
};
/** Three conserved portions share their exact ruler and optional amounts. */
export function RevenuePortions(props: Readonly<Props>): ReactNode {
  const { amounts, index, canvasOffset, receipts, reveal, input, accent } =
    props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      {amounts.map((amount, portion) => {
        const offset =
          (amounts.slice(0, portion).reduce((sum, value) => {
            return sum + value;
          }, 0) *
            340) /
          receipts;
        const color = [tokens.color.accentAlt, tokens.color.highlight, accent][
          portion
        ];
        return (
          <g key={portion}>
            <rect
              data-portion={portion}
              x={offset}
              y={45}
              width={((amount * 340) / receipts) * reveal}
              height={40}
              fill={color}
            />
            {input.showAmounts ? (
              <RevenueAmount
                input={input}
                index={index}
                canvasOffset={canvasOffset}
                portion={portion}
                amount={amount}
                reveal={reveal}
                color={color}
              />
            ) : undefined}
          </g>
        );
      })}
    </g>
  );
}
