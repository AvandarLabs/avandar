import { CARD_ROOMS, type CardRoom } from "../draftLayoutHelpers";
import { ROLE_COPY_KEYS, type DraftType } from "../useDraftType";
import { getMiddleRoom } from "./getMiddleRoom";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { DraftItem } from "../getDraftItems";
import type { Input } from "../UtteranceToModelDraft.schema";

/** The rooms of a card's role and of its label at their sizes. */
export function getCardRooms({
  input,
  item: { kind, label: words },
  type,
  style,
}: Readonly<{
  input: Input;
  item: DraftItem;
  type: DraftType;
  style: ResolvedTypeStyle;
}>): Record<"role" | "label", CardRoom> {
  const role = {
    ...CARD_ROOMS.role,
    text: input.copy[ROLE_COPY_KEYS[kind]],
    fontSize: type.role.fontSize,
    y: CARD_ROOMS.role.y + type.role.drop,
  };
  const label = {
    ...CARD_ROOMS.label,
    text: words,
    fontSize: type.label.fontSize,
    y: CARD_ROOMS.label.y + type.label.drop,
  };
  return kind === "relationships"
    ? { role, label: getMiddleRoom({ role, label, style }) }
    : { role, label };
}
