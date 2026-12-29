import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { formatRevenueAmount } from "../formatRevenueAmount";
import { getNumberLevels } from "../getNumberLevels";
import { RevenueNumber } from "../RevenueNumber";
import { PARTS, usePartColors } from "../usePartColors";
import type { PeriodPlace } from "../revenueLayout.constants";
import type { Input } from "../TermLimitedRevenueShare.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  /** The frame the amounts come on, and the one they can be read by. */
  cue: number;
  last: number;
  input: Input;
  index: number;
  place: PeriodPlace;
  accent: string;
  fontSize: number;
  amounts: readonly number[];
};

const DOT = { x: 8, radius: 4 } as const;
const TEXT_X = 18;
/** The middle of a digit over its baseline, for each unit of its size. */
const MIDDLE = 0.36;

/** The field that decides an amount, for the message about a bad one. */
function _getFieldPath({
  index,
  portion,
}: Readonly<{ index: number; portion: number }>): Array<string | number> {
  if (portion === 1) {
    return ["arrangement", "rateBasisPoints"];
  }
  const field = portion === 0 ? "operatingOutflowMinor" : "receiptsMinor";
  return ["periods", index, field];
}

/**
 * The exact amount of each part, in the order of the parts. An amount of zero
 * keeps its place and looks like every other one.
 */
export function PeriodAmounts({
  input: { money },
  index,
  place,
  accent,
  fontSize,
  amounts,
  ...fade
}: Readonly<Props>): ReactNode {
  const colors = usePartColors(accent);
  const y = getNumberLevels({ place, fontSize }).amounts;
  return PARTS.map((part, portion) => {
    const x = place.amounts.x + portion * place.amounts.step;
    return (
      <CueFadeIn key={part} data-amount={portion} {...fade} step="reveal">
        <circle
          cx={x + DOT.x}
          cy={y - MIDDLE * fontSize}
          r={DOT.radius}
          fill={colors[portion]}
        />
        <RevenueNumber
          x={x + TEXT_X}
          y={y}
          fontSize={fontSize}
          fit={{
            slotId: `periods.${index}.amounts.${portion}`,
            fieldPath: _getFieldPath({ index, portion }),
          }}
        >
          {formatRevenueAmount({ amount: amounts[portion], money })}
        </RevenueNumber>
      </CueFadeIn>
    );
  });
}
