import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { ClassBreakLabel } from "../ClassBreakLabel";
import { ZONE_VALUE } from "./useZoneValueType";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { Input } from "../ChoroplethClassBreaks.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  index: number;
  box: TextFitContainer;
  valueType: RoomyType;
};

const NAME = { y: 21, bottom: 62, maxLines: 3 };

/** The name of a zone, and its value or that it has none. */
export function ZoneWords({
  input: { zones, noDataLabel },
  index,
  box,
  valueType,
}: Readonly<Props>): ReactNode {
  const { label, value } = zones[index];
  const { width, maxLines } = ZONE_VALUE;
  const x = box.left + ZONE_VALUE.x;
  const y = box.top + ZONE_VALUE.y;
  const bottom = box.top + ZONE_VALUE.bottom;
  const room = { x, y, width, bottom, maxLines };
  const zonePath = ["zones", index];
  const fit = { slotId: `zones.${index}.value`, container: box };
  return (
    <>
      <ClassBreakLabel
        {...{ x, width, maxLines: NAME.maxLines }}
        text={label}
        y={box.top + NAME.y}
        bottom={box.top + NAME.bottom}
        kind="label"
        fit={{
          ...{ slotId: `zones.${index}.label`, container: box },
          fieldPath: [...zonePath, "label"],
        }}
      />
      {value === null ? (
        <ClassBreakLabel
          {...room}
          text={noDataLabel}
          kind="label"
          fit={{ ...fit, fieldPath: ["noDataLabel"] }}
        />
      ) : (
        <RoomyLabel
          {...room}
          text={String(value)}
          type={valueType}
          fit={{ ...fit, fieldPath: [...zonePath, "value"] }}
        />
      )}
    </>
  );
}
