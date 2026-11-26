import { CheckedLabels } from "../../primitives/CheckedLabels/CheckedLabels";
import { getGroupingFromCells } from "./getGroupingFromCells";
import { GroupingZone } from "./GroupingZone";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./BoundaryRegroupingEffect.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  slots: readonly TextSlot[];
};
/** Zone summaries change while the complete partition remains accountable. */
export function GroupingLedger({
  input,
  frame,
  accent,
  slots,
}: Readonly<Props>): ReactNode {
  const index = frame < 72 ? 0 : 1;
  return (
    <g>
      <CheckedLabels slots={slots} ids={[`groupings.${index}.label`]} />
      {getGroupingFromCells({ input, index }).map((zone) => {
        return (
          <GroupingZone
            key={zone.id}
            zone={zone}
            groupingIndex={index}
            accent={accent}
            slots={slots}
          />
        );
      })}
    </g>
  );
}
