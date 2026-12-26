import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPlotPointFromVertex } from "./getPlotPointFromVertex";
import { GrowingLine } from "./GrowingLine";
import { useCueProgress } from "./useCueProgress";
import type { Input } from "./GeometryDetailBudget.schema";
import type { DetailTest } from "./getDetailStateFromInput";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; test: DetailTest };

/** The way from the chord to the point that lies farthest from it. */
export function ActiveDeviation({
  input,
  frame,
  test: { farthest, projection, farthestAt, distanceAt },
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const width = useCappedStroke("default");
  const progress = useCueProgress({
    frame,
    cue: farthestAt,
    last: distanceAt,
    step: "reveal",
  });
  const [from, to] = [projection, input.vertices[farthest]].map(
    getPlotPointFromVertex,
  );
  return (
    <g data-deviation-guide={farthest}>
      <GrowingLine
        d={`M${from.x} ${from.y} L${to.x} ${to.y}`}
        {...{ progress, width }}
        color={color.highlight}
      />
    </g>
  );
}
