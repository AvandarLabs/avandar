import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { ZONE_GRID } from "../classBreakPlaces.constants";
import { useClassBreakStroke } from "../useClassBreakStroke";
import { useClassPaint } from "../useClassPaint";
import { ChangedZoneOutline } from "./ChangedZoneOutline";
import { ZoneWords } from "./ZoneWords";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "../ChoroplethClassBreaks.schema";
import type { ZoneClass } from "../getZoneClass";
import type { ClassBreak } from "../useClassBreak";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  index: number;
  category: ZoneClass;
  accent: string;
  classBreak: ClassBreak;
  valueType: RoomyType;
};

/** A zone in its fixed place, in the color of the class it is in. */
export function ClassZone({
  input,
  index,
  category,
  accent,
  classBreak,
  valueType,
}: Readonly<Props>): ReactNode {
  const paint = useClassPaint(accent)[category];
  const strokeWidth = useClassBreakStroke("hairline");
  const { left, top, columnPitch, rowPitch, numColumns } = ZONE_GRID;
  const { width, height } = ZONE_GRID;
  const x = left + (index % numColumns) * columnPitch;
  const y = top + Math.floor(index / numColumns) * rowPitch;
  const box = {
    ...{ left: x, top: y, width, height },
    ...{ radius: 0, stroke: strokeWidth / 2 },
  };
  return (
    <>
      <SteadyRect
        {...{ x, y, width, height, strokeWidth, ...paint }}
        data-class-surface={category}
      />
      <ChangedZoneOutline {...{ input, index, category, classBreak, x, y }} />
      <ZoneWords {...{ input, index, box, valueType }} />
    </>
  );
}
