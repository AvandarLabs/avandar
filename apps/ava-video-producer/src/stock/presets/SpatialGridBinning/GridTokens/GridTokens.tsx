import { propNotEq } from "@avandar/utils";
import { MOST_SEATS } from "../gridPlaces.constants";
import { PointFade } from "../PointFade";
import { PointToken } from "./PointToken";
import type {
  GridBox,
  GridPoint,
} from "../useGridScene/makeGridSceneFromInputAndFrame";
import type { DrawnGridScene } from "../useGridScene/useGridScene";
import type { ReactNode } from "react";

type Props = { scene: DrawnGridScene; frame: number; accent: string };

/** Whether a later point has taken the only seat of a full box. */
function _isReplaced({
  point,
  boxes,
}: Readonly<{ point: GridPoint; boxes: readonly GridBox[] }>): boolean {
  const { members, arrived } = boxes[point.cell];
  return members.length > MOST_SEATS && arrived.at(-1)?.index !== point.index;
}

/** Every point as one token: in the plot, on its way, or in its box. */
export function GridTokens({
  scene: { points, boxes, paint, keySize },
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const counted = points.filter((point) => {
    return point.state === "counted" && !_isReplaced({ point, boxes });
  });
  const others = points.filter(propNotEq("state", "counted"));
  // Later paint covers earlier paint, so the next ones to land come last.
  const shown = [...others.reverse(), ...counted];
  return (
    <g data-tokens>
      {shown.map((point) => {
        return (
          <PointFade
            key={point.id}
            {...{ frame, index: point.index, numPoints: points.length }}
          >
            <PointToken {...{ point, paint, keySize, accent }} />
          </PointFade>
        );
      })}
    </g>
  );
}
