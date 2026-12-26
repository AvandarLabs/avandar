import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import type { Input } from "../ShelterUsableAreaCapacity.schema";
import type { ReactNode } from "react";

type Props = {
  tile: Input["floorTiles"][number];
  roleNumber: string;
  index: number;
  x: number;
  y: number;
  width: number;
  height: number;
};

/** Fits the role number inside the moving floor tile at its painted pose. */
export function FloorTileRole({
  tile,
  roleNumber,
  index,
  x,
  y,
  width,
  height,
}: Readonly<Props>): ReactNode {
  return (
    <LabelSlots
      fits={[
        {
          slotId: `floorTiles.${tile.id}.role`,
          fieldPath: ["floorTiles", index, "role"],
          container: {
            left: x,
            top: y,
            width,
            height,
            radius: 0,
            stroke: 0.5,
          },
        },
      ]}
      labels={[[roleNumber, x + 32, y + 36, 30, 16, 1]]}
    />
  );
}
