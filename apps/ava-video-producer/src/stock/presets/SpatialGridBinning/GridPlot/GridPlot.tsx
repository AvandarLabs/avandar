import { PlotAxes } from "./PlotAxes";
import { SourceBoxes } from "./SourceBoxes";
import { SourceGhosts } from "./SourceGhosts";
import type { Input } from "../SpatialGridBinning.schema";
import type { DrawnGridScene } from "../useGridScene/useGridScene";
import type { ReactNode } from "react";

type Props = { input: Input; scene: DrawnGridScene; accent: string };

/** The two axes and the true places of the points, under the grid. */
export function GridPlot({
  input: { grid, showPointGhosts },
  scene: { boxes, points, paint },
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      <SourceBoxes {...{ grid, boxes, accent }} lineWidth={paint.lineWidth} />
      <PlotAxes />
      {showPointGhosts ? <SourceGhosts points={points} /> : undefined}
    </g>
  );
}
