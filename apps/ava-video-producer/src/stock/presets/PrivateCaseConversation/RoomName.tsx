import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CONVERSATION_LAYOUT } from "./PrivateCaseConversation.constants";
import { useConversationLine } from "./useConversationLine";
import { useRoomRadius } from "./useRoomRadius";
import type { ReactNode } from "react";

/** A room, what it is called and where its name fits. */
export type RoomNameProps = {
  room: keyof typeof CONVERSATION_LAYOUT.rooms;
  label: string;
  /** Whether what the label says has come true. It is quiet until then. */
  isReached: boolean;
  maxLines: number;
  /** Where the room for the label ends. */
  bottom: number;
};

const SIZE = 14;
/** From the room's upper left corner to the name's first baseline. */
const INSET = { x: 22, y: 21 };

/**
 * What a room is called. While that is not true yet, the name lets some of
 * the ground through. It does not take a color of its own, so no theme can
 * make it stand out more before its time than after.
 */
export function RoomName({
  room,
  label,
  isReached,
  maxLines,
  bottom,
}: Readonly<RoomNameProps>): ReactNode {
  const { opacity } = GraphicThemeHooks.useGraphicTheme().atomic;
  const stroke = useConversationLine("room") / 2;
  const radius = useRoomRadius();
  const { x: left, y: top, width, height } = CONVERSATION_LAYOUT.rooms[room];
  return (
    <g opacity={isReached ? 1 : opacity["60"]}>
      <LabelInRoom
        text={label}
        x={left + INSET.x}
        y={top + INSET.y}
        width={width - 2 * INSET.x}
        fontSize={SIZE}
        {...{ maxLines, bottom }}
        fit={{
          slotId: `roomLabels.${room}`,
          fieldPath: ["roomLabels", room],
          container: { left, top, width, height, radius, stroke },
        }}
      />
    </g>
  );
}
