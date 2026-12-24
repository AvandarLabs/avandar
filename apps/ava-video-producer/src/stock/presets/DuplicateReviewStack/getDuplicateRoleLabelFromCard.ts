import type { LabelRoom } from "../../primitives/LabelInRoom/getRoomyLabelSlot";
import type { Input } from "./DuplicateReviewStack.schema";
import type { DuplicateCard } from "./getDuplicateCardsFromProgress";

/** Three lines under a card, over the next group's frame. */
const ROOM = { width: 288, baseline: 16, bottom: 54 };

/** The label that says what the outcome makes of one record. */
export type DuplicateRoleLabel = LabelRoom & {
  role: "retained" | "alternatives";
};

/**
 * What the outcome makes of a record and the room for it under the card. It is
 * measured before the outcome shows, so this reads the authored choice.
 */
export function getDuplicateRoleLabelFromCard({
  card: { x, y, height, group, groupIndex, record, index },
  labels,
}: Readonly<{
  card: DuplicateCard;
  labels: Input["labels"];
}>): DuplicateRoleLabel {
  const role = record.id === group.retainedId ? "retained" : "alternatives";
  return {
    role,
    fit: {
      slotId: `groups.${groupIndex}.records.${index}.role`,
      fieldPath: ["labels", role],
    },
    text: labels[role],
    x: x + 4,
    y: y + height + ROOM.baseline,
    width: ROOM.width,
    fontSize: 12,
    maxLines: 3,
    bottom: y + height + ROOM.bottom,
  };
}
