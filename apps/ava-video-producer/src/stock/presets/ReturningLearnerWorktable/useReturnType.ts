import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./ReturningLearnerWorktable.schema";

/** One size each for the period, for all names, and for numbers on paper. */
export type ReturnType = {
  period: RoomyType;
  label: RoomyType;
  number: RoomyType;
};

/** The narrowest column and the least height that each of them gets. */
const ROOMS = {
  period: { width: 896, maxLines: 1, y: 0, bottom: 10 },
  learner: { width: 90, maxLines: 5, y: 0, bottom: 44 },
  teacher: { width: 84, maxLines: 5, y: 0, bottom: 40 },
  retained: { width: 164, maxLines: 5, y: 0, bottom: 46 },
  sheet: { width: 186, maxLines: 5, y: 0, bottom: 46 },
  task: { width: 178, maxLines: 5, y: 0, bottom: 60 },
  number: { width: 36, maxLines: 1, y: 0, bottom: 4 },
};

/** The sizes of all words, so that alike things look alike. */
export function useReturnType({
  activityLabels,
  people,
  periodLabels,
  priorWork,
  returnActivities,
}: Readonly<Input>): ReturnType {
  return {
    period: useRoomyType({
      step: "xl",
      rooms: Object.values(periodLabels).map((text) => {
        return { ...ROOMS.period, text };
      }),
    }),
    label: useRoomyType({
      step: "3xs",
      rooms: [
        { ...ROOMS.learner, text: people.learner },
        { ...ROOMS.teacher, text: people.teacher },
        { ...ROOMS.retained, text: activityLabels.retained },
        ...priorWork.map(({ label }) => {
          return { ...ROOMS.sheet, text: label };
        }),
        ...returnActivities.flatMap(({ kind, label }) => {
          return [label, activityLabels[kind]].map((text) => {
            return { ...ROOMS.task, text };
          });
        }),
      ],
    }),
    number: useRoomyType({
      step: "3xs",
      rooms: [{ ...ROOMS.number, text: "1" }],
    }),
  };
}
