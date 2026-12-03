import { GrievanceCheckedLabel } from "./GrievanceCheckedLabel";
import type { Input } from "./GrievanceRemedyRetest.schema";
import type { ReactNode } from "react";
/** Inputs for RemedyStageLabels. */
type Props = { frame: number; input: Input };

/** Each stage retains its authored label only after that action is reached. */
export function RemedyStageLabels({
  frame,
  input,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      <GrievanceCheckedLabel slotId="labels.issue" />
      {frame >= 78 ? (
        <GrievanceCheckedLabel slotId="labels.repair" />
      ) : undefined}
      {frame >= 88 && input.testResults.after !== "not-tested" ? (
        <GrievanceCheckedLabel slotId="labels.test" />
      ) : undefined}
    </g>
  );
}
