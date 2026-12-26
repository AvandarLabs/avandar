import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { BLOCK, CARD, GROUP, PLAN, RESULT } from "./boundaryLayout.constants";
import { getProtectedGroups } from "./getProtectedGroups";
import type {
  LabelRoom,
  RoomyType,
} from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./ProtectedWorkBoundary.schema";

/** Where the rooms of names and kinds meet when both are at their longest. */
const NAMES_BOTTOM = 188;
const KINDS_Y = 202;

/** The rooms of the words in the blocks and on the cards. */
function _getBlockRooms({ slots, request, labels }: Input): LabelRoom[] {
  const block = PLAN.width / slots.length;
  const width = block - 2 * BLOCK.margin;
  const { left, right, ...text } = CARD.text;
  const card = { ...text, width: block - 2 * CARD.gap - left - right };
  return [
    { ...card, text: request.label },
    ...slots.flatMap(({ label, kind, workLabel }) => {
      const name = {
        text: label,
        width,
        maxLines: BLOCK.maxLines.name,
        y: BLOCK.wordsY,
        bottom: NAMES_BOTTOM,
      };
      const kindRoom = {
        text: labels[kind],
        width,
        maxLines: BLOCK.maxLines.kind,
        y: KINDS_Y,
        bottom: BLOCK.wordsBottom,
      };
      const work = workLabel === null ? [] : [{ ...card, text: workLabel }];
      return [name, kindRoom, ...work];
    }),
  ];
}

/** One size for every word of the plan, whatever the frame shows of them. */
export function useBoundaryType(input: Input): RoomyType {
  const { deferred, rescheduled, protected: closed } = input.labels;
  const widest = getProtectedGroups(input).map(({ left, right }) => {
    return right - left - 2 * GROUP.indent;
  });
  const height = PLAN.y - GROUP.label - GROUP.top;
  const groupRoom = { y: 12, bottom: height, maxLines: GROUP.maxLines };
  return useRoomyType({
    step: "3xs",
    rooms: [
      ..._getBlockRooms(input),
      {
        ...groupRoom,
        text: closed,
        width: Math.max(...widest, GROUP.narrowest),
      },
      { ...groupRoom, text: deferred, width: RESULT.width },
      {
        ...groupRoom,
        text: rescheduled,
        width: Math.max(PLAN.width / input.slots.length, RESULT.narrowest),
        bottom: GROUP.top - RESULT.top,
        maxLines: RESULT.maxLines,
      },
    ],
  });
}
