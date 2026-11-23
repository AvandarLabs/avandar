import { Text } from "../graphics-common/Text";
import type { SingleLineTextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { GraphicTextRole } from "../graphics-common/graphicCommon.types";
import type { ReactNode } from "react";

/**
 * Paints the same actual role and local geometry declared by chart
 * producers.
 */
export function ChartText({
  slot,
  role = "body",
  fill,
  children,
}: Readonly<{
  slot: SingleLineTextSlot;
  role?: GraphicTextRole;
  fill?: string;
  children?: ReactNode;
}>): ReactNode {
  return (
    <Text
      x={slot.x}
      y={slot.y}
      anchor={slot.anchor}
      role={role}
      fittedSize={slot.fontSize}
      fill={fill}
      slotContext={slot}
    >
      {children ?? slot.text}
    </Text>
  );
}
