import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
};

/**
 * Paints one checked `effective-permission-grants` label through `LabelSlots`,
 * preserving exact Classic `<g><text>` markup and generic span positions.
 */
export function PermissionCheckedSlot({ slotId }: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(slotId);
  return (
    <LabelSlots
      labels={[
        [
          slot.text,
          slot.x,
          slot.y,
          slot.width,
          slot.fontSize as FitTextSize,
          slot.maxLines,
        ],
      ]}
      slotContexts={[slot]}
    />
  );
}
