import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { BOX_ROOMS, ONE_LINE } from "../gridPlaces.constants";
import { WaitingSign } from "../WaitingSign";
import type { GridBox } from "../useGridScene/makeGridSceneFromInputAndFrame";
import type { ReactNode } from "react";

type Props = { box: GridBox; ink: string; numPoints: number };

/** From the end of the count's room to the middle of the waiting sign. */
const SIGN = { right: 9, y: 20 };

/** How many points a box holds, once one has landed or all have. */
export function BoxCount({
  box: { cell, numArrived, place },
  ink,
  numPoints,
}: Readonly<Props>): ReactNode {
  const { countY, countRight, countWidth, headBottom } = BOX_ROOMS;
  const right = place.x + place.width - countRight;
  const figure = {
    width: countWidth,
    maxLines: ONE_LINE,
    y: place.y + countY,
    bottom: place.y + headBottom,
  };
  const { fontSize, drop } = useRoomyType({
    step: "2xl",
    rooms: [{ ...figure, text: String(numPoints) }],
  });
  return numArrived === undefined ? (
    <WaitingSign name={cell} x={right - SIGN.right} y={place.y + SIGN.y} />
  ) : (
    <LabelInRoom
      {...{ ...figure, fontSize, y: figure.y + drop }}
      text={String(numArrived)}
      x={right}
      anchor="end"
      color={ink}
      fit={{ slotId: `cells.${cell}.count`, fieldPath: ["points"] }}
    />
  );
}
