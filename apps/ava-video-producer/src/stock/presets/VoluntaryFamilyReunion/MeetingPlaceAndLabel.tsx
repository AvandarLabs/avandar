import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { useQuietInk } from "../../primitives/useQuietInk";
import { MeetingPlace } from "./MeetingPlace";
import { REUNION_PLACES } from "./reunionPlaces.constants";
import type { Input } from "./VoluntaryFamilyReunion.schema";
import type { ReactNode } from "react";

const TITLE_ROOM = { width: 820, maxLines: 2, y: 48, bottom: 100 };

/** The meeting place and its name, behind the groups and their cards. */
export function MeetingPlaceAndLabel({
  input,
}: Readonly<{ input: Input }>): ReactNode {
  const { fontSize, drop } = useRoomyType({
    step: "md",
    rooms: [{ ...TITLE_ROOM, text: input.meetingLabel }],
  });
  return (
    <>
      <MeetingPlace input={input} />
      <LabelInRoom
        {...TITLE_ROOM}
        fit={{ slotId: "meetingLabel", fieldPath: ["meetingLabel"] }}
        text={input.meetingLabel}
        x={REUNION_PLACES.canopy.middle}
        y={TITLE_ROOM.y + drop}
        fontSize={fontSize}
        anchor="middle"
        color={useQuietInk()}
      />
    </>
  );
}
