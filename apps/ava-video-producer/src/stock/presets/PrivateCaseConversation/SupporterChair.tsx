import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CONVERSATION_LAYOUT } from "./PrivateCaseConversation.constants";
import { useConversationLine } from "./useConversationLine";
import type { ReactNode } from "react";

type Props = { room: keyof typeof CONVERSATION_LAYOUT.chairs };

/** One of the supporter's two chairs, at the height they sit at. */
export function SupporterChair({ room }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const line = useConversationLine("chair");
  const { x, y } = CONVERSATION_LAYOUT.chairs[room];
  const seatY = y + 38;
  return (
    <g data-furniture={`${room}-chair`}>
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${x} ${y} V${seatY} H${x + 48} V${seatY - 14} M${x} ${seatY} V${seatY + 18} M${x + 48} ${seatY} V${seatY + 18}`,
        }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.inactive}
        strokeWidth={line}
      />
    </g>
  );
}
