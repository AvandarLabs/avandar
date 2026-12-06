import { propEq } from "@avandar/utils";
import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { LocalQuerySum } from "./LocalQuerySum";
import { LocalResultCategory } from "./LocalResultCategory";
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
  const result = input.rows
    .filter(propEq("category", input.request.selectedCategory))
    .reduce((sum, { value }) => {
      return sum + value;
    }, 0);
  return (
    <g>
      <LabelSlots
        fits={[
          {
            slotId: "boundaryLabels.result",
            fieldPath: ["boundaryLabels", "result"],
          },
        ]}
        labels={[[input.boundaryLabels.result, 360, 120, 190, 14, 4]]}
      />
      <LocalQuerySum {...{ result, accent }} />
      <LocalResultCategory
        category={input.request.selectedCategory}
        accent={accent}
      />
    </g>
  );
}
