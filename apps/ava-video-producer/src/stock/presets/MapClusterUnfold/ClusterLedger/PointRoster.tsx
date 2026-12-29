import { propEq } from "@avandar/utils";
import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { POINT_LIST } from "../MapClusterUnfold.constants";
import { PointFade } from "../PointFade";
import { PointId } from "./PointId";
import { usePointIdPlace } from "./usePointIdPlace";
import type { Input } from "../MapClusterUnfold.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };

/**
 * Every point keeps its row, whatever the map does. Its ID stands on the
 * baseline of its entry, or under it where the row has no room for both.
 */
export function PointRoster({ input, frame }: Readonly<Props>): ReactNode {
  const { points, clusters, showMemberIds } = input;
  const { x, y, width, rowHeight, toId } = POINT_LIST;
  const entries = points.map(({ label, clusterId }, index) => {
    const group = clusters.findIndex(propEq("id", clusterId)) + 1;
    const top = y + index * rowHeight;
    return {
      text: `${index + 1} · ${label} → ${group}`,
      width,
      maxLines: 2,
      y: top,
      bottom: top + (showMemberIds ? toId - 13 : toId),
    };
  });
  const { fontSize, drop } = useRoomyType({ step: "3xs", rooms: entries });
  const idPlace = usePointIdPlace({ input, entries, fontSize });
  return points.map(({ id }, index) => {
    const entry = entries[index];
    return (
      <PointFade
        key={id}
        data-roster-point={id}
        {...{ frame, index, numPoints: points.length }}
      >
        <LabelInRoom
          {...{ ...entry, x, fontSize }}
          y={entry.y + drop}
          fit={{
            slotId: `points.${index}.label`,
            fieldPath: ["points", index, "label"],
          }}
        />
        {showMemberIds ? (
          <PointId
            {...{ index, value: id, x: idPlace.x, scale: idPlace.scale }}
            y={entry.y + (idPlace.isBeside ? drop : toId)}
          />
        ) : undefined}
      </PointFade>
    );
  });
}
