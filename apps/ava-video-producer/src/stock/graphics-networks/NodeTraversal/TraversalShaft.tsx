import { SketchedShape } from "../../primitives/SketchedShape";
import { getSegmentPartFromSpan } from "./getTrimmedSegmentFromPoints";
import { DRAW_ON_LENGTH } from "./NodeTraversal.constants";
import { getSpanProgress } from "./traversalBoxHelpers";
import type { TraversalEdgeLayout } from "./useTraversalLayout";
import type { ComponentProps, ReactNode } from "react";

type Props = {
  layout: Pick<TraversalEdgeLayout, "segment" | "spans">;
  /** How much of the whole edge has drawn, from 0 to 1. */
  drawn: number;
  stroke: Omit<ComponentProps<typeof SketchedShape>, "shape">;
};

/** The line of one neutral edge, drawn in on both sides of a label it meets. */
export function TraversalShaft({
  layout,
  drawn,
  stroke,
}: Readonly<Props>): ReactNode {
  const { segment, spans } = layout;
  return (
    <>
      {spans.map((span) => {
        const { from, to } = getSegmentPartFromSpan({ segment, span });
        return (
          <SketchedShape
            key={span.start}
            shape={{ kind: "path", d: `M${from.x} ${from.y} L${to.x} ${to.y}` }}
            {...stroke}
            pathLength={DRAW_ON_LENGTH}
            strokeDasharray={DRAW_ON_LENGTH}
            strokeDashoffset={
              DRAW_ON_LENGTH * (1 - getSpanProgress({ span, drawn }))
            }
          />
        );
      })}
    </>
  );
}
