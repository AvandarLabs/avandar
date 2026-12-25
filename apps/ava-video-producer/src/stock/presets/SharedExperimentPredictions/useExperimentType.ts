import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { EXPERIMENT_PLACES } from "./experimentPlaces.constants";
import type {
  LabelRoom,
  RoomyType,
} from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./SharedExperimentPredictions.schema";

/** One size each for the title, the headings, all names and all amounts. */
export type ExperimentType = {
  title: RoomyType;
  heading: RoomyType;
  name: RoomyType;
  value: RoomyType;
};

const { name, ordinal, value } = EXPERIMENT_PLACES.row;

/** The narrowest column and the least height that each of them gets. */
const ROOMS = {
  title: { width: 880, maxLines: 1, y: 0, bottom: 12 },
  heading: { width: 320, maxLines: 2, y: 0, bottom: 26 },
  name: { width: name.width, maxLines: 3, y: 0, bottom: 34 },
  ordinal: { width: ordinal.width, maxLines: 1, y: 0, bottom: 34 },
  value: { width: value.width, maxLines: 2, y: 0, bottom: 20 },
  end: { width: 66, maxLines: 5, y: 0, bottom: 70 },
  caption: { width: 880, maxLines: 1, y: 0, bottom: 8 },
};

/** The rooms of all names and of the words beside the ruler. */
function _getNameRooms({
  labels,
  learners,
}: Readonly<Pick<Input, "labels" | "learners">>): LabelRoom[] {
  return [
    { ...ROOMS.heading, text: labels.observation },
    { ...ROOMS.heading, text: labels.origin },
    ...learners.flatMap(({ label }, index) => {
      return [
        { ...ROOMS.name, text: label },
        { ...ROOMS.ordinal, text: String(index + 1) },
      ];
    }),
  ];
}

/** The sizes of all words, so that alike things look alike. */
export function useExperimentType({
  caption,
  labels,
  learners,
  observationDistance,
  track,
}: Readonly<Input>): ExperimentType {
  return {
    title: useRoomyType({
      step: "2xl",
      rooms: [{ ...ROOMS.title, text: labels.experiment }],
    }),
    heading: useRoomyType({
      step: "md",
      rooms: [labels.prediction, `${observationDistance} ${track.unit}`].map(
        (text) => {
          return { ...ROOMS.heading, text };
        },
      ),
    }),
    name: useRoomyType({
      step: "xs",
      rooms: _getNameRooms({ labels, learners }),
    }),
    value: useRoomyType({
      step: "3xs",
      rooms: [
        { ...ROOMS.caption, text: caption },
        { ...ROOMS.end, text: `${track.maximum} ${track.unit}` },
        ...learners.map(({ predictionDistance }) => {
          return {
            ...ROOMS.value,
            text: `${predictionDistance} ${track.unit}`,
          };
        }),
      ],
    }),
  };
}
