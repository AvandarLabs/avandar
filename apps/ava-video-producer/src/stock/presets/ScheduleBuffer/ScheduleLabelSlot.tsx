import { ScheduleCheckedLabel } from "./ScheduleCheckedLabel";
import { ScheduleLabelBackdrop } from "./ScheduleLabelBackdrop";
import { ScheduleValues } from "./ScheduleValues";
import type { ReactNode } from "react";

type SlotIds = {
  label: string;
  value: string;
  unit: string;
};

type Props = {
  index: number;
  slotIds: Readonly<SlotIds>;
  value: number;
  showValues: boolean;
  targetX: number;
  color: string;
  numSlots: number;
};
/** Fixed external label slots keep duration geometry quantitatively honest. */
export function ScheduleLabelSlot({
  index,
  slotIds,
  value,
  showValues,
  targetX,
  color,
  numSlots,
}: Readonly<Props>): ReactNode {
  const slotWidth = 880 / numSlots;
  const x = 40 + index * slotWidth;
  return (
    <g>
      <ScheduleLabelBackdrop
        targetX={targetX}
        index={index}
        x={x}
        slotWidth={slotWidth}
        color={color}
      />
      <ScheduleCheckedLabel slotId={slotIds.label} color={color} />
      {showValues ? (
        <ScheduleValues
          value={value}
          valueSlotId={slotIds.value}
          unitSlotId={slotIds.unit}
        />
      ) : undefined}
    </g>
  );
}
