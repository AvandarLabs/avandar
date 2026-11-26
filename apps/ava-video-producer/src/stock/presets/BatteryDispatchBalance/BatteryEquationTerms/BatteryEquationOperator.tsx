import { Text } from "../../../graphics-common/Text";
import { useStockRawTextSlot } from "../../../primitives/useStockRawTextSlot";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  fill: string;
};

/** Paints one checked secondary-role operator symbol in the energy equation. */
export function BatteryEquationOperator({
  slotId,
  fill,
}: Readonly<Props>): ReactNode {
  const slot = useStockRawTextSlot(slotId);
  return (
    <Text x={slot.x} y={slot.y} role="secondary" fill={fill} slotContext={slot}>
      {slot.text}
    </Text>
  );
}
