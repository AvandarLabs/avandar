import { ActiveTest } from "./ActiveTest";
import { DetailHeadings } from "./DetailHeadings";
import { DetailLedger } from "./DetailLedger/DetailLedger";
import { DetailTrace } from "./DetailTrace";
import { getDetailStateFromInput } from "./getDetailStateFromInput";
import { RemovedDeviationGuides } from "./RemovedDeviationGuides";
import { SourceVertices } from "./SourceVertices";
import { TraceLegend } from "./TraceLegend";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./GeometryDetailBudget.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/**
 * A line loses the points it can do without. One chord at a time is tested,
 * and its verdict reaches the line, the list and both counts on one frame.
 * No point ever moves.
 */
export function GeometryDetailBudget({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const state = getDetailStateFromInput({ input, frame });
  const { activeTest, removed, vertexStates } = state;
  return (
    <g>
      <DetailHeadings copy={input.copy} />
      <TraceLegend labels={input.labels} accent={accent} />
      <g data-detail-plot="line">
        <DetailTrace {...{ input, frame, accent, state }} />
        {input.showDeviationGuides ? (
          <RemovedDeviationGuides removed={removed} vertices={input.vertices} />
        ) : undefined}
        {activeTest ? (
          <ActiveTest {...{ input, frame }} test={activeTest} />
        ) : undefined}
        <SourceVertices {...{ input, frame, accent, vertexStates }} />
      </g>
      <DetailLedger {...{ input, frame, accent, state }} />
    </g>
  );
}
