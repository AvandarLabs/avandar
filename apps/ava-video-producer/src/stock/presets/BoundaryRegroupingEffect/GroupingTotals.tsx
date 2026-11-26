import { CheckedLabels } from "../../primitives/CheckedLabels/CheckedLabels";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./BoundaryRegroupingEffect.schema";
import type { ReactNode } from "react";

const BASE_TOTAL_IDS = [
  "copy.total",
  "totals.records",
  "copy.records",
  "totals.population",
  "copy.population",
] as const;

const NORMALIZED_IDS = ["copy.per", "rateBase"] as const;

type Props = { input: Input; slots: readonly TextSlot[] };
/** Overall numerator and denominator remain visible for both partitions. */
export function GroupingTotals({ input, slots }: Readonly<Props>): ReactNode {
  return (
    <g>
      <CheckedLabels slots={slots} ids={BASE_TOTAL_IDS} />
      {input.measure === "normalized" ? (
        <CheckedLabels slots={slots} ids={NORMALIZED_IDS} />
      ) : undefined}
    </g>
  );
}
