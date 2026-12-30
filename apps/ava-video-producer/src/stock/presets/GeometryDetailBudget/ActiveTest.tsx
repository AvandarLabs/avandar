import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { ActiveChord } from "./ActiveChord";
import { ActiveDeviation } from "./ActiveDeviation";
import { getPlotPointFromVertex } from "./getPlotPointFromVertex";
import { VertexRing } from "./VertexRing";
import type { Input } from "./GeometryDetailBudget.schema";
import type { DetailTest } from "./getDetailStateFromInput";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; test: DetailTest };

/**
 * The test that runs: the chord that would stand for a stretch of the line,
 * then the point farthest from it and how far away that is.
 */
export function ActiveTest({ input, frame, test }: Readonly<Props>): ReactNode {
  const { farthest, startsAt, farthestAt } = test;
  const { vertices, showDeviationGuides } = input;
  return (
    <g>
      <CueFadeIn frame={frame} cue={startsAt} last={farthestAt} step="reveal">
        <ActiveChord vertices={vertices} test={test} />
      </CueFadeIn>
      {frame < farthestAt ? undefined : (
        <g>
          {showDeviationGuides ? (
            <ActiveDeviation {...{ input, frame, test }} />
          ) : undefined}
          <VertexRing {...getPlotPointFromVertex(vertices[farthest])} />
        </g>
      )}
    </g>
  );
}
