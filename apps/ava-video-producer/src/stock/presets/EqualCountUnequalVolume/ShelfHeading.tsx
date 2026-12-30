import { FittedLabel } from "../../primitives/RoomyLabel/FittedLabel";
import { PlacedLabel } from "../../primitives/RoomyLabel/PlacedLabel";
import { useFittingType } from "../../primitives/RoomyLabel/useFittingType";
import { WORDS } from "./volumePlaceHelpers";
import type { Input } from "./EqualCountUnequalVolume.schema";
import type { ReactNode } from "react";

type Props = { input: Input; groupIndex: number; shelfY: number };

/** The room for the number, up to what is counted. */
const COUNT_WIDTH = 30;

/** The name of a shelf, and under it how many of what it holds. */
export function ShelfHeading({
  input: { groups, itemKind },
  groupIndex,
  shelfY,
}: Readonly<Props>): ReactNode {
  const { label, items } = groups[groupIndex];
  const line = { y: shelfY + 40, bottom: shelfY + 49, maxLines: 1 };
  const count = { ...line, text: String(items.length), width: COUNT_WIDTH };
  const kind = { ...line, text: itemKind, width: 200 };
  const countType = useFittingType({ step: "md", rooms: [count] });
  const kindType = useFittingType({ step: "3xs", rooms: [kind] });
  const slot = `groups.${groupIndex}`;
  return (
    <g>
      <FittedLabel
        text={label}
        fieldPath={["groups", String(groupIndex), "label"]}
        step="xs"
        {...{ x: WORDS.x, y: shelfY + 11, bottom: shelfY + 30 }}
        {...{ width: WORDS.width, maxLines: 2 }}
      />
      <PlacedLabel
        {...{ ...count, x: WORDS.x, type: countType }}
        fit={{
          slotId: `${slot}.count`,
          fieldPath: ["groups", groupIndex, "items"],
        }}
      />
      <PlacedLabel
        {...{ ...kind, x: WORDS.x + COUNT_WIDTH, type: kindType }}
        fit={{ slotId: `${slot}.itemKind`, fieldPath: ["itemKind"] }}
      />
    </g>
  );
}
