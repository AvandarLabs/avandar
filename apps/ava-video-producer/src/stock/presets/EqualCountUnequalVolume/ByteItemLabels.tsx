import { VolumeCheckedText } from "./VolumeCheckedText";
import type { Input } from "./EqualCountUnequalVolume.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  groupIndex: number;
  itemIndex: number;
  x: number;
};
/** Full authored item labels and optional rounded byte display. */
export function ByteItemLabels({
  input,
  groupIndex,
  itemIndex,
  x,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      <g>
        <VolumeCheckedText
          slotId={`groups.${groupIndex}.items.${itemIndex}.label`}
          x={x + 10}
        />
      </g>
      {input.showItemSizes ? (
        <g>
          <VolumeCheckedText
            slotId={`groups.${groupIndex}.items.${itemIndex}.size`}
            x={x + 225}
          />
        </g>
      ) : null}
    </g>
  );
}
