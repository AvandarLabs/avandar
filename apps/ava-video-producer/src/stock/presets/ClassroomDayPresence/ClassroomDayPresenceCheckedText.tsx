import { Text } from "../../graphics-common/Text";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import type { GraphicTextRole } from "../../graphics-common/graphicCommon.types";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  role?: GraphicTextRole;
  fill?: string;
  children: ReactNode;
};

/**
 * Paints one checked `classroom-day-presence` single-line `<Text>` slot while
 * preserving exact Classic SVG attributes and generic preflight geometry.
 */
export function ClassroomDayPresenceCheckedText({
  slotId,
  role = "body",
  fill,
  children,
}: Readonly<Props>): ReactNode {
  const slot = useStockRawTextSlot(slotId);
  return (
    <Text
      x={slot.x}
      y={slot.y}
      role={role}
      anchor={slot.anchor}
      fill={fill}
      slotContext={slot}
    >
      {children}
    </Text>
  );
}
