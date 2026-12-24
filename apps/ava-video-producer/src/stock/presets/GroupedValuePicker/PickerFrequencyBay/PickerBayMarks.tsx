import type { PickerValueGroup } from "../getPickerGroupsFromInput";
import type { PickerContact } from "../getPickerTripsFromInput";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  accent: string;
  group: PickerValueGroup;
  /** Where and when each of its copies lands. */
  contacts: readonly PickerContact[];
};

/** One mark for each counted copy, beside it. */
const MARK = { x: 154, width: 12, height: 8 };

/** Counts the copies of a bay, each one on the frame it lands. */
export function PickerBayMarks({
  frame,
  accent,
  group,
  contacts,
}: Readonly<Props>): ReactNode {
  return contacts.map((contact) => {
    return frame >= contact.frame ? (
      <rect
        key={contact.y}
        data-frequency-token={String(group.value)}
        x={group.x + MARK.x}
        y={contact.y + (group.cardHeight - MARK.height) / 2}
        width={MARK.width}
        height={MARK.height}
        fill={accent}
      />
    ) : null;
  });
}
