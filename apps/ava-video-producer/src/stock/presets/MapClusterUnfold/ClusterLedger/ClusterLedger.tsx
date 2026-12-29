import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { CLUSTER_CUES } from "../clusterCues.constants";
import { POINT_LIST } from "../MapClusterUnfold.constants";
import { ClusterCounts } from "./ClusterCounts";
import { PointRoster } from "./PointRoster";
import type { Input } from "../MapClusterUnfold.schema";
import type { ClusterScene } from "../useClusterScene/useClusterScene";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  scene: ClusterScene;
  accent: string;
};

/**
 * The list of all points and their total, which never change, and the groups
 * with their counts, which show only while the points are together.
 */
export function ClusterLedger({
  input,
  frame,
  scene,
  accent,
}: Readonly<Props>): ReactNode {
  const total = {
    text: `${input.labels.total}: ${input.points.length}`,
    width: POINT_LIST.width,
    maxLines: 3,
    y: 536,
    bottom: 588,
  };
  const type = useRoomyType({ step: "xs", rooms: [total] });
  const { points: cue, stand: last } = CLUSTER_CUES;
  return (
    <g>
      <PointRoster {...{ input, frame }} />
      <CueFadeIn {...{ frame, cue, last }} step="reveal">
        <ClusterCounts {...{ input, scene, accent }} />
        <g data-total={input.points.length}>
          <RoomyLabel
            {...{ ...total, type }}
            x={POINT_LIST.x}
            fit={{ slotId: "labels.total", fieldPath: ["labels", "total"] }}
          />
        </g>
      </CueFadeIn>
    </g>
  );
}
