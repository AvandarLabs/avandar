import { ReturningCheckedLabel } from "./ReturningCheckedLabel";
import type { Input } from "./ReturningLearnerWorktable.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };
/** Draws the PriorWorkHeading group with fixed authored geometry. */
export function PriorWorkHeading({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const period =
    frame < 36
      ? input.periodLabels.before
      : frame < 72
        ? input.periodLabels.interruption
        : input.periodLabels.return;
  return (
    <>
      <ReturningCheckedLabel slotId="periodLabels" text={period} />
      <ReturningCheckedLabel slotId="activityLabels.retained" />
      {input.priorWork.map((work, index) => {
        return (
          <g key={work.id}>
            <ReturningCheckedLabel
              slotId={`priorWork.${index}.number`}
              color={accent}
            />
            <ReturningCheckedLabel slotId={`priorWork.${index}.label`} />
          </g>
        );
      })}
    </>
  );
}
