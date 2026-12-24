import type { PickerValueGroup } from "../getPickerGroupsFromInput";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  accent: string;
  group: PickerValueGroup;
  /** The frames its copies land on, the first one first. */
  contacts: readonly number[];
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
  return contacts.map((contact, rank) => {
    // The stack fills from its foot up, and so do its marks.
    const slotTop = group.slotTop + (group.count - 1 - rank) * group.pitch;
    return frame >= contact ? (
      <rect
        key={`${contact}-${slotTop}`}
        data-frequency-token={String(group.value)}
        x={group.x + MARK.x}
        y={slotTop + (group.cardHeight - MARK.height) / 2}
        width={MARK.width}
        height={MARK.height}
        fill={accent}
      />
    ) : null;
  });
}
