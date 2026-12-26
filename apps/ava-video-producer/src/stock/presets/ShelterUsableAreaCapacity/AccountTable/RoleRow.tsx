import { getRoomySizes } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { getCapacityFromFloorTiles } from "../getCapacityFromFloorTiles";
import { SHELTER_CUES } from "../shelterCues.constants";
import { TABLE } from "../shelterPlaces.constants";
import { useWordStack } from "../WordStack/useWordStack";
import { WordStack } from "../WordStack/WordStack";
import { Figure } from "./Figure";
import { RoleKey } from "./RoleKey";
import { FLOOR_ROLES } from "./roles.constants";
import type { ShelterLayout } from "../shelterLayout/shelterLayout.types";
import type { Input } from "../ShelterUsableAreaCapacity.schema";
import type { FloorRole, ShelterPaints } from "../useShelterPaints";
import type { ReactNode } from "react";

type Props = {
  role: FloorRole;
  input: Input;
  frame: number;
  layout: ShelterLayout;
  paints: ShelterPaints;
};

/** What a role is called, how it looks on the plan and how large it is. */
export function RoleRow({
  role,
  input,
  frame,
  layout,
  paints,
}: Readonly<Props>): ReactNode {
  const { words, areaRight, areaWidth, roles, key } = TABLE;
  const index = FLOOR_ROLES.indexOf(role);
  const top = roles.top + index * roles.height;
  const fontSize = layout.words;
  const { labels, middle } = useWordStack({
    texts: [input.copy[role]],
    width: words.width,
    fontSize,
    room: { top, bottom: top + roles.height, align: "middle" },
  });
  const [keySize] = getRoomySizes(Math.min(layout.number, key.largestNumber));
  return (
    <g data-account={`role.${role}`}>
      {frame < SHELTER_CUES.usable ? undefined : (
        <Figure
          figure={String(getCapacityFromFloorTiles(input).roleAreas[role])}
          x={areaRight}
          anchor="end"
          width={areaWidth}
          fontSize={layout.area}
          middle={middle}
          fit={{ slotId: `legend.${role}.area`, fieldPath: ["floorTiles"] }}
        />
      )}
      <RoleKey
        {...{ role, middle }}
        fontSize={keySize}
        paint={role === "sleeping" ? paints.sleeping : paints.other}
      />
      <WordStack
        {...{ ...words, fontSize }}
        places={labels}
        fits={[{ slotId: `copy.${role}`, fieldPath: ["copy", role] }]}
      />
    </g>
  );
}
