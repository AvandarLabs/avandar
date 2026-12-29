import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { CARD, CARD_PADDING, CARD_ROOMS } from "./draftLayoutHelpers";
import { getDraftItems, type DraftKind } from "./getDraftItems";
import type { RoomyType } from "../../primitives/RoomyLabel/roomyLabelHelpers";
import type { Input } from "./UtteranceToModelDraft.schema";

/** The sizes of the words on every card. */
export type DraftType = {
  role: RoomyType;
  label: RoomyType;
};

/** The copy that names the role of a card. */
export const ROLE_COPY_KEYS = {
  entities: "entity",
  relationships: "relationship",
  attributes: "attribute",
} as const satisfies Record<DraftKind, keyof Input["copy"]>;

/** The width the words of a card are broken at. */
export const CARD_TEXT_WIDTH = CARD.width - 2 * CARD_PADDING;

/**
 * How low the label of a relation may end in larger letters. It stands around
 * the middle of its card, which it would leave if it took all of the room.
 */
const LARGE_RELATION_BOTTOM = 80;

/** The sizes of the roles and of the labels, the same on every card. */
export function useDraftType(input: Readonly<Input>): DraftType {
  const items = getDraftItems(input);
  const width = CARD_TEXT_WIDTH;
  const role = useRoomyType({
    step: "3xs",
    rooms: items.map(({ kind }) => {
      const text = input.copy[ROLE_COPY_KEYS[kind]];
      return { ...CARD_ROOMS.role, text, width };
    }),
  });
  const label = useRoomyType({
    step: "xs",
    rooms: items.map(({ kind, label: text }) => {
      const room = { ...CARD_ROOMS.label, text, width };
      return kind === "relationships"
        ? { ...room, bottom: LARGE_RELATION_BOTTOM }
        : room;
    }),
  });
  return { role, label };
}
