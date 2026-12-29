import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PointKey } from "./PointKey";
import type { ClusterScene } from "../useClusterScene/useClusterScene";
import type { ReactNode } from "react";

type Props = Pick<ClusterScene, "paint" | "keySize"> &
  ClusterScene["keys"][number];

/** The numbers of the points in one place, beside its mark or its count. */
export function PlaceKeys({
  place: { members },
  keys: { x, y, width, height, text, leader },
  paint,
  keySize,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const [first] = members;
  return (
    <g data-place-keys={text}>
      {leader ? (
        <g data-key-leader={text}>
          <SteadyShape
            shape={{
              kind: "line",
              x1: leader.from.x,
              y1: leader.from.y,
              x2: leader.to.x,
              y2: leader.to.y,
            }}
            profile={sketch.shape}
            stroke={paint.mark}
            strokeWidth={paint.leaderWidth}
          />
        </g>
      ) : undefined}
      <PointKey
        text={text}
        x={x + width / 2}
        y={y + height / 2}
        fontSize={keySize}
        color={paint.ink}
        fit={{ slotId: `places.${first}.keys`, fieldPath: ["points", first] }}
      />
    </g>
  );
}
