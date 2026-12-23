import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CONVERSATION_LAYOUT } from "./PrivateCaseConversation.constants";
import type { ReactNode } from "react";

type Props = {
  room: keyof typeof CONVERSATION_LAYOUT.rooms;
  label: string;
  /** Whether what the label says has come true. It is quiet until then. */
  isReached: boolean;
  maxLines: number;
  /** Where the next thing under the label begins. */
  bottom: number;
};

const NAME_SIZE = 14;

/** One of the two rooms: its outline with its name in the upper corner. */
export function ConversationRoom({
  room,
  label,
  isReached,
  maxLines,
  bottom,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const box = CONVERSATION_LAYOUT.rooms[room];
  const radius = scales.corner(20);
  return (
    <g>
      <SteadyRect
        data-room={room}
        {...box}
        rx={radius}
        fill="none"
        stroke={color.line}
      />
      <LabelInRoom
        text={label}
        x={box.x + 22}
        y={box.y + 21}
        width={box.width - 44}
        fontSize={NAME_SIZE}
        maxLines={maxLines}
        bottom={bottom}
        color={isReached ? undefined : color.textMuted}
        fit={{
          slotId: `roomLabels.${room}`,
          fieldPath: ["roomLabels", room],
          container: {
            left: box.x,
            top: box.y,
            width: box.width,
            height: box.height,
            radius,
            stroke: 0.5,
          },
        }}
      />
    </g>
  );
}
