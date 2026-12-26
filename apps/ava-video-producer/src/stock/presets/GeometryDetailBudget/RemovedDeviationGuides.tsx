import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPlotPointFromVertex } from "./getPlotPointFromVertex";
import type { Input } from "./GeometryDetailBudget.schema";
import type { DetailState } from "./getDetailStateFromInput";
import type { ReactNode } from "react";

type Props = Pick<DetailState, "removed"> & { vertices: Input["vertices"] };

/** The short way from every point that went to the line without it. */
export function RemovedDeviationGuides({
  removed,
  vertices,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  return removed.map(({ index, distance, projection }) => {
    const [from, to] = [vertices[index], projection].map(
      getPlotPointFromVertex,
    );
    return (
      <SteadyShape
        key={index}
        data-removed-index={index}
        data-distance={distance}
        shape={{ kind: "line", x1: from.x, y1: from.y, x2: to.x, y2: to.y }}
        profile={sketch.shape}
        stroke={color.highlight}
        strokeDasharray={atomic.dash.dense.join(" ")}
        strokeWidth={strokeWidth}
      />
    );
  });
}
