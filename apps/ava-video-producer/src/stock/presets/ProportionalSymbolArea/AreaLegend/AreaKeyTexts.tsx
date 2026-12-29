import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { AREA_KEY } from "../areaPlaces.constants";
import type { Input } from "../ProportionalSymbolArea.schema";
import type { ReactNode } from "react";

type Props = Pick<Input, "areaPerUnit" | "unitLabel">;

/** The area of one unit, over what is counted. */
export function AreaKeyTexts({
  areaPerUnit,
  unitLabel,
}: Readonly<Props>): ReactNode {
  const { y, textX: x, textWidth: width } = AREA_KEY;
  const area = {
    text: `1 = ${areaPerUnit} px²`,
    width,
    maxLines: 1,
    y: y + 5,
    bottom: y + 14,
  };
  const unit = {
    text: unitLabel,
    width,
    maxLines: 1,
    y: y + 27,
    bottom: y + 33,
  };
  const areaType = useRoomyType({ step: "2xl", rooms: [area] });
  const unitType = useRoomyType({ step: "xs", rooms: [unit] });
  return (
    <g>
      <LabelInRoom
        {...{ ...area, x }}
        y={area.y + areaType.drop}
        fontSize={areaType.fontSize}
        fit={{ slotId: "legend.area", fieldPath: ["areaPerUnit"] }}
      />
      <LabelInRoom
        {...{ ...unit, x }}
        y={unit.y + unitType.drop}
        fontSize={unitType.fontSize}
        fit={{ slotId: "legend.unit", fieldPath: ["unitLabel"] }}
      />
    </g>
  );
}
