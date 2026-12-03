import { Text } from "../../../graphics-common/Text";
import { useStockRawTextSlot } from "../../../primitives/useStockRawTextSlot";
import { ObservationCheckedLabel } from "../ObservationCheckedLabel";
import { ObservationFieldCheckLabel } from "../ObservationFieldCheckLabel/ObservationFieldCheckLabel";
import type { ReactNode } from "react";

type Props = {
  index: number;
  highlightColor: string;
};

/** Renders one checked field-check row with index, label, and value slots. */
export function ObservationFieldCheckRow({
  index,
  highlightColor,
}: Readonly<Props>): ReactNode {
  const numberSlot = useStockRawTextSlot(`fieldChecks.${index}.number`);
  return (
    <g>
      <Text
        x={numberSlot.x}
        y={numberSlot.y}
        role="data"
        fill={highlightColor}
        slotContext={numberSlot}
      >
        {numberSlot.text}
      </Text>
      <ObservationFieldCheckLabel index={index} />
      <ObservationCheckedLabel slotId={`fieldChecks.${index}.value`} />
    </g>
  );
}
