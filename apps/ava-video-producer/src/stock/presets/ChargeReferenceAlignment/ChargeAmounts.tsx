import { FittedLabel } from "../../primitives/RoomyLabel/FittedLabel";
import { KEY_COLUMN } from "./chargePlaceHelpers";
import { ComparedAmounts } from "./ComparedAmounts";
import { CHARGE_CUES } from "./getRowCue";
import { SeparateAmounts } from "./SeparateAmounts";
import { SignedDifference } from "./SignedDifference";
import type { Input } from "./ChargeReferenceAlignment.schema";
import type { ChargeComparison } from "./getComparisonFromInput";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  comparison: ChargeComparison;
};

/** Both amounts, and only for the same case their bars and difference. */
export function ChargeAmounts({
  input,
  frame,
  accent,
  comparison,
}: Readonly<Props>): ReactNode {
  const { isMatched, difference } = comparison;
  const y = isMatched ? 392 : 440;
  const isFinal = frame >= CHARGE_CUES.difference;
  return (
    <g>
      <FittedLabel
        text={input.money.currencyLabel}
        fieldPath={["money", "currencyLabel"]}
        step="3xs"
        {...{ ...KEY_COLUMN, y, bottom: y + 34, maxLines: 3 }}
      />
      {isMatched ? (
        <ComparedAmounts {...{ input, frame, accent, comparison }} />
      ) : (
        <SeparateAmounts {...{ input, comparison }} />
      )}
      {isFinal && input.showDifference && difference !== undefined ? (
        <SignedDifference {...{ input, comparison }} minor={difference} />
      ) : null}
      {isFinal && difference ? (
        <FittedLabel
          text={input.copy.review}
          fieldPath={["copy", "review"]}
          step="xs"
          {...{ x: KEY_COLUMN.x, y: 546, bottom: 564, width: 880, maxLines: 1 }}
        />
      ) : null}
    </g>
  );
}
