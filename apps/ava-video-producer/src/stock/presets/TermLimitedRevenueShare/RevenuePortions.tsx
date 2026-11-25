import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RevenueAmount } from "./RevenueAmount";
import type { Input } from "./TermLimitedRevenueShare.schema";
import type { ReactNode } from "react";

type Props = {
  periodIndex: number;
  amounts: number[];
  receipts: number;
  reveal: number;
  input: Input;
  accent: string;
};
function _getPortionOffset(
  amounts: readonly number[],
  portion: number,
  receipts: number,
): number {
  const prior = amounts.slice(0, portion).reduce((sum, value) => {
    return sum + value;
  }, 0);
  return (prior * 340) / receipts;
}

/** Three conserved portions share their exact ruler and optional amounts. */
export function RevenuePortions(props: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const colors = [tokens.color.accentAlt, tokens.color.highlight, props.accent];
  return (
    <g>
      {props.amounts.map((amount, portion) => {
        const offset = _getPortionOffset(
          props.amounts,
          portion,
          props.receipts,
        );
        const color = colors[portion];
        return (
          <g key={portion}>
            <rect
              data-portion={portion}
              x={offset}
              y={45}
              width={((amount * 340) / props.receipts) * props.reveal}
              height={40}
              fill={color}
            />
            {props.input.showAmounts ? (
              <RevenueAmount
                periodIndex={props.periodIndex}
                input={props.input}
                portion={portion}
                amount={amount}
                reveal={props.reveal}
                color={color}
              />
            ) : undefined}
          </g>
        );
      })}
    </g>
  );
}
