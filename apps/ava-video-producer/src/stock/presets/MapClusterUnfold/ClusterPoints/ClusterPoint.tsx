import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { POINT_MARK } from "../MapClusterUnfold.constants";
import { PointKey } from "./PointKey";
import type { Input } from "../MapClusterUnfold.schema";
import type { ClusterPlace } from "../useClusterScene/getClusterPlaces";
import type { ClusterScene } from "../useClusterScene/useClusterScene";
import type { ReactNode } from "react";

type Props = Pick<ClusterScene, "paint" | "keySize"> & {
  point: Input["points"][number];
  index: number;
  place: ClusterPlace;
};

/** How heavy the outline of a mark may be, as a share of its size. */
const MOST_OUTLINE = 0.2;

/** One point. Its number stands in it as long as it has the room. */
export function ClusterPoint({
  point,
  index,
  place: { x, y, members, isCounted, markRadius },
  paint,
  keySize,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const hasNumber =
    !isCounted && members.length === 1 && markRadius >= POINT_MARK.numberRadius;
  return (
    <g>
      <SteadyShape
        data-point={point.id}
        data-cluster-id={point.clusterId}
        shape={{ kind: "circle", cx: x, cy: y, r: markRadius }}
        profile={sketch.shape}
        fill={paint.mark}
        stroke={paint.mark}
        strokeWidth={Math.min(paint.lineWidth, markRadius * MOST_OUTLINE)}
      />
      {hasNumber ? (
        <PointKey
          {...{ x, y }}
          text={String(index + 1)}
          fontSize={keySize}
          color={paint.number}
          fit={{ slotId: `points.${index}.key`, fieldPath: ["points", index] }}
        />
      ) : undefined}
    </g>
  );
}
