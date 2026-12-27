import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MAP_PLOT, POINT_MARK } from "../MapClusterUnfold.constants";
import type { Input } from "../MapClusterUnfold.schema";
import type { ClusterPaint } from "../useClusterScene/useClusterPaint";
import type { ReactNode } from "react";

type Props = { points: Input["points"]; paint: ClusterPaint };

/** Small rings that keep the true places while the points are away. */
export function PointOrigins({ points, paint }: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  return points.map(({ id, x, y }) => {
    return (
      <g key={id} data-origin={id}>
        <SteadyShape
          shape={{
            kind: "circle",
            cx: MAP_PLOT.x + (x * MAP_PLOT.width) / 100,
            cy: MAP_PLOT.y + (y * MAP_PLOT.height) / 100,
            r: POINT_MARK.originRadius,
          }}
          profile={sketch.shape}
          stroke={paint.origin}
          strokeWidth={Math.min(paint.lineWidth, POINT_MARK.originRadius / 2)}
        />
      </g>
    );
  });
}
