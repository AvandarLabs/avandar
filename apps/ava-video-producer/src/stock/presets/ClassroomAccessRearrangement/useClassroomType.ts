import { prop } from "@avandar/utils";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./ClassroomAccessRearrangement.schema";

/** The room of some words, from their first baseline down. */
type WordRoom = Readonly<{
  x: number;
  y: number;
  width: number;
  maxLines: number;
  bottom: number;
}>;

type Word = "title" | "phase" | "adaptation" | "caption" | "name" | "number";

/** The rooms of the words. Those of the number are beside a learner's head. */
export const WORDS: Readonly<Record<Word, WordRoom>> = {
  title: { x: 48, y: 38, width: 864, maxLines: 1, bottom: 58 },
  phase: { x: 48, y: 78, width: 864, maxLines: 1, bottom: 96 },
  adaptation: { x: 48, y: 525, width: 276, maxLines: 3, bottom: 575 },
  caption: { x: 48, y: 589, width: 864, maxLines: 1, bottom: 598 },
  name: { x: 770, y: 142, width: 155, maxLines: 3, bottom: 185 },
  // Measured from the shoulder of the learner.
  number: { x: 11, y: -11, width: 14, maxLines: 1, bottom: -5 },
};
/** From one name of the roster to the next. */
export const NAME_PITCH = 60;

/** The type sizes of the graphic. */
export type ClassroomType = Record<Word, RoomyType>;

/**
 * The sizes a theme gives the words, as far as their rooms allow. Words that
 * belong together share one size.
 */
export function useClassroomType({
  activity,
  phaseLabels,
  adaptations,
  caption,
  learners,
}: Input): ClassroomType {
  const title = useRoomyType({
    step: "2xl",
    rooms: [{ ...WORDS.title, text: activity.label }],
  });
  const phase = useRoomyType({
    step: "md",
    rooms: [phaseLabels.before, phaseLabels.after].map((text) => {
      return { ...WORDS.phase, text };
    }),
  });
  const adaptation = useRoomyType({
    step: "xs",
    rooms: adaptations.map(prop("label")).map((text) => {
      return { ...WORDS.adaptation, text };
    }),
  });
  const captionType = useRoomyType({
    step: "3xs",
    rooms: [{ ...WORDS.caption, text: caption }],
  });
  const name = useRoomyType({
    step: "xs",
    rooms: learners.map(prop("label")).map((text) => {
      return { ...WORDS.name, text };
    }),
  });
  const number = useRoomyType({
    step: "3xs",
    rooms: learners.map((_learner, index) => {
      return { ...WORDS.number, text: String(index + 1) };
    }),
  });
  return { title, phase, adaptation, caption: captionType, name, number };
}
