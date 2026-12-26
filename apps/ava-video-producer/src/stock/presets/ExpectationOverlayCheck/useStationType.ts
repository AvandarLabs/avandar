import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { CAPTIONS, PAIR, RESULT } from "./stationLayout.constants";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./ExpectationOverlayCheck.schema";

/** One size for every word of the cases, whatever the frame shows of them. */
export function useStationType({ tests, labels }: Input): RoomyType {
  const { width, maxLines, name, input } = CAPTIONS;
  const column = { width, maxLines };
  const { expected, observed, ...results } = labels;
  return useRoomyType({
    step: "3xs",
    rooms: [
      ...tests.flatMap((item) => {
        return [
          { ...column, ...name, text: item.label },
          { ...column, ...input, text: item.inputLabel },
        ];
      }),
      ...[expected, observed].map((text) => {
        const bottom = PAIR.slotDrop;
        return { text, width: PAIR.width, maxLines: 1, y: 0, bottom };
      }),
      ...Object.values(results).map((text) => {
        const { y, bottom, right, wordsX, maxLines: mostLines } = RESULT;
        return { text, width: right - wordsX, maxLines: mostLines, y, bottom };
      }),
    ],
  });
}
