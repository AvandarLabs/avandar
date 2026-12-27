import { getRefreshPlanFromInput } from "./getRefreshPlanFromInput";
import { REFRESH_CUES } from "./refreshCues.constants";
import { RefreshHeadings } from "./RefreshHeadings";
import { RefreshPlanMark } from "./RefreshPlan/RefreshPlanMark";
import { RefreshSourceRow } from "./RefreshPlan/RefreshSourceRow";
import { RefreshCase } from "./RefreshRecord/RefreshCase";
import { RefreshWriteCount } from "./RefreshWriteCount/RefreshWriteCount";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./StatePreservingSourceRefresh.schema";
import type { ReactNode } from "react";

/** Frame-driven authored study props. */
export type Props = GraphicProps & { input: Input };

/**
 * A fresh source is compared with the cases in a rail beside them. Then, on
 * one frame, it renames a case or notes that it is missing. What people
 * decided about a case never changes.
 */
export function StatePreservingSourceRefresh({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const plan = getRefreshPlanFromInput(input);
  const isApplied = frame >= REFRESH_CUES.apply;
  return (
    <g>
      <RefreshHeadings {...{ input, isApplied }} />
      {plan.map((step) => {
        const drawing = { step, frame, numSteps: plan.length };
        return (
          <g key={step.record.id}>
            <RefreshSourceRow {...drawing} />
            <RefreshPlanMark {...drawing} />
            <RefreshCase {...{ input, step, accent, isApplied }} />
          </g>
        );
      })}
      {input.showWriteCount ? (
        <RefreshWriteCount {...{ input, plan, isApplied }} />
      ) : null}
    </g>
  );
}
