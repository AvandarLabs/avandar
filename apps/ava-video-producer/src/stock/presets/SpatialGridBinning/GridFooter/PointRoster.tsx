import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { ONE_LINE, PLOT } from "../gridPlaces.constants";
import { PointFade } from "../PointFade";
import type { Input } from "../SpatialGridBinning.schema";
import type { ReactNode } from "react";

type Props = Pick<Input, "points"> & { frame: number };

/** Four points to a row, each with its number and its ID. */
const LIST = {
  y: 534,
  numColumns: 4,
  columnWidth: 220,
  rowHeight: 22,
  toId: 38,
  idWidth: 176,
};

/** The ID behind every number. */
export function PointRoster({ points, frame }: Readonly<Props>): ReactNode {
  const { y, numColumns, columnWidth, rowHeight, toId, idWidth } = LIST;
  const rows = points.map(({ id }, index) => {
    const baseline = y + Math.floor(index / numColumns) * rowHeight;
    const line = { maxLines: ONE_LINE, y: baseline, bottom: baseline + 7 };
    const x = PLOT.x + (index % numColumns) * columnWidth;
    return {
      id,
      number: { ...line, text: `${index + 1} ·`, x, width: toId - 2 },
      name: { ...line, text: id, x: x + toId, width: idWidth },
    };
  });
  const rooms = rows.flatMap(({ number, name }) => {
    return name.text === "" ? [number] : [number, name];
  });
  const { fontSize, drop } = useRoomyType({ step: "3xs", rooms });
  return rows.map(({ id, number, name }, index) => {
    return (
      <PointFade key={id} {...{ frame, index, numPoints: points.length }}>
        <LabelInRoom
          {...{ ...number, fontSize, y: number.y + drop }}
          fit={{
            slotId: `points.${index}.ordinal`,
            fieldPath: ["points", index],
          }}
        />
        <LabelInRoom
          {...{ ...name, fontSize, y: name.y + drop }}
          fit={{
            slotId: `points.${index}.id`,
            fieldPath: ["points", index, "id"],
          }}
        />
      </PointFade>
    );
  });
}
