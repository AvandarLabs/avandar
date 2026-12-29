import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { GROUP_LIST, MAP_PLOT } from "../MapClusterUnfold.constants";
import { GroupCount } from "./GroupCount";
import type { Input } from "../MapClusterUnfold.schema";
import type { ClusterScene } from "../useClusterScene/useClusterScene";
import type { ReactNode } from "react";

type Props = { input: Input; scene: ClusterScene; accent: string };

/** The groups under the map, with their counts while the points are there. */
export function ClusterCounts({
  input: { points, clusters },
  scene,
  accent,
}: Readonly<Props>): ReactNode {
  const { columnStep, columnWidth, y, countY } = GROUP_LIST;
  const names = clusters.map(({ label }, index) => {
    return {
      text: `${index + 1} · ${label}`,
      width: columnWidth,
      maxLines: 3,
      y,
      bottom: countY - 19,
    };
  });
  const type = useRoomyType({ step: "3xs", rooms: names });
  return clusters.map(({ id }, index) => {
    const x = MAP_PLOT.x + index * columnStep;
    const members = points.flatMap((point, member) => {
      return point.clusterId === id ? [member] : [];
    });
    const fieldPath = ["clusters", index];
    return (
      <g key={id}>
        <RoomyLabel
          {...{ ...names[index], x, type }}
          fit={{
            slotId: `clusters.${index}.label`,
            fieldPath: [...fieldPath, "label"],
          }}
        />
        {scene.phase.name === "together" ? (
          <g data-cluster={id} data-count={members.length}>
            <GroupCount {...{ index, members, x, scene, accent }} />
          </g>
        ) : undefined}
      </g>
    );
  });
}
