import { getInnerBox } from "./getInnerBox";
import { MeasureLines } from "./MeasureLines";
import type { Box } from "./getMapBoxFromRect";
import type { Plot } from "./getPlotsFromInput";
import type { ReactNode } from "react";

type Props = {
  plot: Plot;
  /** How far the inner line has come. */
  distance: number;
  hatchId: string;
  isMeasured: boolean;
};

/** A box as a path. */
function _getPath({ x, y, width, height }: Box): string {
  const [right, bottom] = [x + width, y + height];
  return `M${x} ${y}L${right} ${y}L${right} ${bottom}L${x} ${bottom}Z`;
}

/**
 * What a plot has to leave free so far: the hatch between its outline and the
 * inner line, and the distance on every side. A plot of which nothing is left
 * is hatched in full.
 */
export function PlotSetback({
  plot: { id, box, isEmpty },
  distance,
  hatchId,
  isMeasured,
}: Readonly<Props>): ReactNode {
  const inner = getInnerBox({ box, distance });
  return (
    <g>
      <path
        data-setback-hatch={id}
        d={_getPath(box) + (inner ? _getPath(inner) : "")}
        fill={`url(#${hatchId})`}
        fillRule="evenodd"
      />
      {inner && isMeasured && !isEmpty ? (
        <MeasureLines {...{ id, inner }} outer={box} />
      ) : undefined}
    </g>
  );
}
