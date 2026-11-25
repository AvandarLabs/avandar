import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { LocalQueryResultSummary } from "./LocalQueryResultSummary";
import { getLocalSumFromInput } from "./SchemaPlanLocalExecutionTextGeometry";
import type { Input } from "./SchemaPlanLocalExecution.schema";
import type { ReactNode } from "react";

type Props = { input: Input; accent: string };

/**
 * Exact equality membership and finite local sum stay beside the retained
 * table.
 */
export function LocalQueryResult({
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const result = getLocalSumFromInput(input);
  const resultLabelSlot = useStockWrappedTextSlot("boundaryLabels.result");
  return (
    <g>
      <LabelSlots
        labels={[[input.boundaryLabels.result, 360, 120, 190, 14, 4]]}
        slotContexts={[resultLabelSlot]}
      />
      <LocalQueryResultSummary
        result={result}
        selectedCategory={input.request.selectedCategory}
        accent={accent}
      />
    </g>
  );
}
