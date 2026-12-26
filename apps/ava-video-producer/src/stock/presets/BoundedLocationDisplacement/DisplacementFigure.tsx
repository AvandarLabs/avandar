import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { MAP_FRAME, ROWS } from "./displacementPlaces.constants";
import type {
  LabelRoom,
  RoomyType,
} from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { DisplacementCues } from "./getDisplacementCues";
import type { ReactNode } from "react";

type Props = {
  room: LabelRoom;
  type: RoomyType;
  index: number;
  cues: DisplacementCues;
  frame: number;
};

/** How far a location was moved, from the moment its line has settled. */
export function DisplacementFigure({
  room,
  type,
  index,
  cues,
  frame,
}: Readonly<Props>): ReactNode {
  return (
    <CueFadeIn
      frame={frame}
      cue={cues.settled}
      last={cues.settledWhole}
      step="reveal"
    >
      <RoomyLabel
        {...{ ...room, type, x: MAP_FRAME.localX + ROWS.detailX }}
        fit={{
          slotId: `locations.${index}.bound`,
          fieldPath: ["locations", index],
        }}
      />
    </CueFadeIn>
  );
}
