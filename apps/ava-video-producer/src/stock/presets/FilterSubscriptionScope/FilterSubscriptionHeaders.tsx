import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { Input } from "./FilterSubscriptionScope.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
};

/** Renders the top copy and metric labels for `FilterSubscriptionScope`. */
export function FilterSubscriptionHeaders({
  input,
}: Readonly<Props>): ReactNode {
  const contextSlot = useStockWrappedTextSlot("copy.context");
  const sourceSlot = useStockWrappedTextSlot("copy.source");
  const resultSlot = useStockWrappedTextSlot("copy.result");
  const metricSlot = useStockWrappedTextSlot("metric.valueLabel");
  return (
    <LabelSlots
      slotContexts={[contextSlot, sourceSlot, resultSlot, metricSlot]}
      labels={[
        [input.copy.context, 48, 28, 864, 14, 1],
        [input.copy.source, 48, 53, 404, 12, 3],
        [input.copy.result, 516, 53, 396, 12, 3],
        [input.metric.valueLabel, 636, 112, 276, 12, 3],
      ]}
    />
  );
}
