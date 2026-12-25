import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { LUNCH_PLACES } from "./lunchPlaces.constants";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./SchoolLunchTrayComposition.schema";

/** One size each for the title, the tally, all words, and the note. */
export type LunchType = {
  title: RoomyType;
  tally: RoomyType;
  word: RoomyType;
  caption: RoomyType;
};

/** The narrowest column and the least height that each of them gets. */
const ROOMS = {
  title: { width: 880, maxLines: 1, y: 0, bottom: 10 },
  tally: { width: 84, maxLines: 1, y: 0, bottom: 12 },
  component: { width: 156, maxLines: 3, y: 0, bottom: 38 },
  learner: {
    width: LUNCH_PLACES.learner.nameWidth,
    maxLines: 3,
    y: 0,
    bottom: 42,
  },
  count: { width: 480, maxLines: 1, y: 0, bottom: 6 },
  missing: { width: 244, maxLines: 3, y: 0, bottom: 40 },
  caption: { width: 880, maxLines: 1, y: 0, bottom: 8 },
};

/** The sizes of all words, so that alike things look alike. */
export function useLunchType({
  caption,
  labels,
  learners,
  plannedComponents,
  trays,
}: Readonly<Input>): LunchType {
  return {
    title: useRoomyType({
      step: "2xl",
      rooms: [{ ...ROOMS.title, text: labels.plan }],
    }),
    tally: useRoomyType({
      step: "2xl",
      rooms: [{ ...ROOMS.tally, text: `${trays.length} / ${learners.length}` }],
    }),
    word: useRoomyType({
      step: "xs",
      rooms: [
        ...plannedComponents.map(({ label }) => {
          return { ...ROOMS.component, text: label };
        }),
        ...learners.map(({ label }) => {
          return { ...ROOMS.learner, text: label };
        }),
        { ...ROOMS.count, text: labels.matchesPlan },
        { ...ROOMS.count, text: labels.plannedTrays },
        { ...ROOMS.missing, text: labels.missing },
      ],
    }),
    caption: useRoomyType({
      step: "3xs",
      rooms: [{ ...ROOMS.caption, text: caption }],
    }),
  };
}
