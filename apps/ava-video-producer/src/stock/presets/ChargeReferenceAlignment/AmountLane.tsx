import { AmountWords } from "./AmountWords";
import { getLaneTop, LANES } from "./chargePlaceHelpers";
import { getAmountText } from "./getAmountText";
import type { Input } from "./ChargeReferenceAlignment.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  source: "invoice" | "reference";
  index: number;
  minor: number;
  domain: number;
  /** How long its bar is on this frame. */
  barWidth: number;
  fill: string;
};

/** The words of both lanes start side by side, over the bar. */
function _getWordRooms(index: number) {
  const top = getLaneTop(index);
  const room = { y: top - 20, bottom: top - 3 };
  const { amountX, nameX, zeroX, width } = LANES;
  return {
    amount: {
      ...room,
      x: amountX,
      width: nameX - amountX - 10,
      maxLines: 1,
    },
    // The bracket may run down past the end of the scale.
    name: {
      ...room,
      x: nameX,
      width: zeroX + width - nameX - 14,
      maxLines: 2,
    },
  };
}

/** An exact amount, whose it is, and its bar on the shared scale. */
export function AmountLane({
  input,
  source,
  index,
  minor,
  domain,
  barWidth,
  fill,
}: Readonly<Props>): ReactNode {
  return (
    <g data-total-minor={minor} data-currency-scale={domain}>
      <rect
        data-amount-ruler={index}
        x={LANES.zeroX}
        y={getLaneTop(index)}
        height={LANES.heights[input.focus]}
        width={barWidth}
        fill={fill}
      />
      <AmountWords
        source={source}
        name={input.copy[source]}
        amount={getAmountText({ minor, money: input.money })}
        rooms={_getWordRooms(index)}
      />
    </g>
  );
}
