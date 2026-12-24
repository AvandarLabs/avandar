import { MAP_PLOT, POINT_MARK } from "../MapClusterUnfold.constants";
import type { Input } from "../MapClusterUnfold.schema";
import type { ClusterPaint } from "../useClusterScene/useClusterPaint";
import type { ReactNode } from "react";

type Props = { points: Input["points"]; paint: ClusterPaint };

/** Small rings that keep the true places while the points are away. */
export function PointOrigins({ points, paint }: Readonly<Props>): ReactNode {
  return points.map(({ id, x, y }) => {
    return (
      <circle
        key={id}
        data-origin={id}
        cx={MAP_PLOT.x + (x * MAP_PLOT.width) / 100}
        cy={MAP_PLOT.y + (y * MAP_PLOT.height) / 100}
        r={POINT_MARK.originRadius}
        fill="none"
        stroke={paint.origin}
        strokeWidth={Math.min(paint.lineWidth, POINT_MARK.originRadius / 2)}
      />
    );
  });
}
