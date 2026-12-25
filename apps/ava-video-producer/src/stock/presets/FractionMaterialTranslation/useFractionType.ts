import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./FractionMaterialTranslation.schema";

/** One size each for the lesson, its fraction, all names, and the answers. */
export type FractionType = {
  lesson: RoomyType;
  fraction: RoomyType;
  label: RoomyType;
  answer: RoomyType;
};

/** The narrowest column and the least height that each of them gets. */
const ROOMS = {
  lesson: { width: 850, maxLines: 1, y: 0, bottom: 12 },
  fraction: { width: 850, maxLines: 1, y: 0, bottom: 12 },
  learner: { width: 220, maxLines: 5, y: 0, bottom: 62 },
  material: { width: 220, maxLines: 5, y: 0, bottom: 44 },
  caption: { width: 850, maxLines: 2, y: 0, bottom: 28 },
  answer: { width: 220, maxLines: 1, y: 0, bottom: 8 },
};

/** The sizes of all words, so that alike things look alike. */
export function useFractionType({
  caption,
  fraction: { numerator, denominator },
  lessonLabel,
  representations,
}: Readonly<Input>): FractionType {
  const answer = `${numerator} / ${denominator}`;
  return {
    lesson: useRoomyType({
      step: "xl",
      rooms: [{ ...ROOMS.lesson, text: lessonLabel }],
    }),
    fraction: useRoomyType({
      step: "2xl",
      rooms: [{ ...ROOMS.fraction, text: answer }],
    }),
    label: useRoomyType({
      step: "xs",
      rooms: [
        { ...ROOMS.caption, text: caption },
        ...representations.flatMap(({ learnerLabel, materialLabel }) => {
          return [
            { ...ROOMS.learner, text: learnerLabel },
            { ...ROOMS.material, text: materialLabel },
          ];
        }),
      ],
    }),
    answer: useRoomyType({
      step: "xl",
      rooms: [{ ...ROOMS.answer, text: answer }],
    }),
  };
}
