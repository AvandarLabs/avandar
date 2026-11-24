import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { useWorkspaceCapacityTextSlot } from "../useWorkspaceCapacityTextSlot";
import type { ReactNode } from "react";

type Props = {
  label: string;
  slotId: string;
  x: number;
  y: number;
};

/** Renders the optional full resource name inside `ResourceTab`. */
export function ResourceTabLabel({
  label,
  slotId,
  x,
  y,
}: Readonly<Props>): ReactNode {
  const slotContext = useWorkspaceCapacityTextSlot(slotId, x, y);
  return (
    <LabelSlots
      labels={[[label, x + 5, y + 36, 68, 12, 6]]}
      slotContexts={[slotContext]}
    />
  );
}
