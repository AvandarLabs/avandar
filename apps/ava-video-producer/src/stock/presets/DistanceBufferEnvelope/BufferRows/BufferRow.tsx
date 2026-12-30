import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ROWS } from "../bufferLayout.constants";
import { BufferNumeral } from "../BufferNumeral";
import { getNameRoom } from "../getNameRoom";
import { NAME_WIDTHS } from "../useBufferType";
import { useNumeralType } from "../useNumeralType";
import type { RoomyType } from "../../../primitives/RoomyLabel/roomyLabelHelpers";
import type { BufferPlace } from "../getBufferPlaces";
import type { ReactNode } from "react";

type Props = {
  place: BufferPlace;
  showDistances: boolean;
  type: RoomyType;
};

/** Where the number, the name and the distance of a row stand. */
const COLUMNS = { key: 440, name: 466, distanceEnd: 670 } as const;
/** The width between the names and the way of the copies. */
const DISTANCE_WIDTH = 60;
/** The digits a distance is given with. */
const PRECISION = 4;

/** The number, the name and the distance of one location. */
export function BufferRow({
  place: { location, index, distance },
  showDistances,
  type,
}: Readonly<Props>): ReactNode {
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const { fontSize, drop } = useNumeralType({
    width: DISTANCE_WIDTH,
    // The digits and a point.
    length: PRECISION + 1,
  });
  const digits = {
    y: ROWS.y + index * ROWS.pitch + Math.max(drop, type.drop),
    fontSize,
    fontWeight: data.fontWeight,
    fill: data.color,
  };
  const fieldPath = ["locations", index];
  const slotId = `locations.${index}`;
  return (
    <g data-distance={distance}>
      <BufferNumeral fit={{ slotId: `${slotId}.key`, fieldPath }}>
        <text x={COLUMNS.key} {...digits}>
          {index + 1}
        </text>
      </BufferNumeral>
      <RoomyLabel
        {...getNameRoom({ row: index, width: NAME_WIDTHS.source })}
        {...{ type, text: location.label, x: COLUMNS.name }}
        fit={{ slotId: `${slotId}.source`, fieldPath: [...fieldPath, "label"] }}
      />
      {showDistances ? (
        <BufferNumeral fit={{ slotId: `${slotId}.distance`, fieldPath }}>
          <text
            data-distance-label={location.id}
            {...digits}
            x={COLUMNS.distanceEnd}
            textAnchor="end"
          >
            {Number(distance.toPrecision(PRECISION))}
          </text>
        </BufferNumeral>
      ) : undefined}
    </g>
  );
}
