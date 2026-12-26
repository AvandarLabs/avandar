import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { getLandmarksFromInput } from "./getLandmarksFromInput";
import { LABEL_ROOMS } from "./labelRooms.constants";
import { useListType } from "./LandmarkList/useListType";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./CoordinateFrameRegistration.schema";

/** The labels that share a size. */
export type RegistrationType = Record<
  "context" | "heads" | "units" | "numbers" | "overlayName" | "list",
  RoomyType
>;

/** The type of every label, as large as the theme asks and rooms allow. */
export function useRegistrationType(input: Readonly<Input>): RegistrationType {
  const { copy, frames, showCoordinatePairs } = input;
  const rooms = LABEL_ROOMS;
  return {
    context: useRoomyType({
      step: "md",
      rooms: [{ ...rooms.context, text: copy.context }],
    }),
    heads: useRoomyType({
      step: "xs",
      rooms: [
        { ...rooms.before, text: copy.before },
        { ...rooms.after, text: copy.after },
        { ...rooms.frame, text: frames.source },
        { ...rooms.frame, text: frames.target },
      ],
    }),
    units: useRoomyType({
      step: "3xs",
      rooms: [
        { ...rooms.unit, text: frames.sourceUnit },
        { ...rooms.unit, text: frames.targetUnit },
      ],
    }),
    numbers: useRoomyType({
      step: "3xs",
      rooms: [{ ...rooms.number, text: "100" }],
    }),
    overlayName: useRoomyType({
      step: "3xs",
      rooms: [{ ...rooms.overlayName, text: frames.target }],
    }),
    list: useListType({
      landmarks: getLandmarksFromInput(input),
      hasPairs: showCoordinatePairs,
    }),
  };
}
