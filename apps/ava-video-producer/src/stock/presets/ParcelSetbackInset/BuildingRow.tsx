import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { getSizeText } from "./getSizeText";
import { SETBACK_CUES } from "./setbackCues.constants";
import { TABLE } from "./setbackPlaces.constants";
import type { Input } from "./ParcelSetbackInset.schema";
import type { ReactNode } from "react";

type Props = {
  structure: Input["structure"];
  frame: number;
  accent: string;
  hasSizes: boolean;
};

/** The side of the sample of the building's color. */
const SWATCH = 14;

function _getRooms(structure: Input["structure"]) {
  const y = TABLE.buildingY;
  const { width } = TABLE;
  return {
    name: { text: structure.label, width, maxLines: 1, y, bottom: y + 5 },
    size: {
      text: getSizeText(structure),
      width,
      maxLines: 2,
      y: y + 22,
      bottom: y + 46,
    },
  };
}

/** The building by name and size, on the frame it appears on the map. */
export function BuildingRow({
  structure,
  frame,
  accent,
  hasSizes,
}: Readonly<Props>): ReactNode {
  const y = TABLE.buildingY;
  const { name, size } = _getRooms(structure);
  const type = useRoomyType({ step: "3xs", rooms: [name, size] });
  return frame < SETBACK_CUES.building ? undefined : (
    <g>
      <rect
        x={TABLE.numbersX - SWATCH / 2}
        y={y - 4 - SWATCH / 2}
        width={SWATCH}
        height={SWATCH}
        fill={accent}
      />
      <RoomyLabel
        {...name}
        x={TABLE.plotX}
        type={type}
        fit={{ slotId: "structure.label", fieldPath: ["structure", "label"] }}
      />
      {hasSizes ? (
        <RoomyLabel
          {...size}
          x={TABLE.plotX}
          type={type}
          fit={{ slotId: "structure.dimensions", fieldPath: ["structure"] }}
        />
      ) : undefined}
    </g>
  );
}
